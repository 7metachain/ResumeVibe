'use server';

/**
 * Job-marketplace server actions.
 *
 * Source of jobs:
 *   - boss   → written by the Python scraper service via service_role
 *   - manual → written here from `createManualJob` when the user pastes JD text
 *
 * Reads use the user's session client (RLS allows authenticated read on
 * `status != removed`). Writes for `manual` source go through the user's
 * session as well — RLS is intentionally permissive on insert here because
 * we want the user's curated paste-in JDs to live alongside scraped ones.
 *
 * NOTE: We deliberately do NOT call `parseJD` synchronously on insert.
 * Parsing happens lazily on the detail page when the user actually opens
 * the job, so we don't spend tokens on jobs nobody clicks.
 */

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { createClient, createServiceClient } from '@/lib/supabase/server';
import { ensureDemoJobsSeeded } from '@/lib/demo-jobs-seed';
import { runPrompt } from '@/lib/llm/run';
import { scraper, ScraperError } from '@/lib/scraper/client';
import { ok, err, type Result } from '@/lib/utils/result';
import type { Database, JdParsed } from '@/types/database';

const PAGE_SIZE = 20;

type JobRow = Database['public']['Tables']['jobs']['Row'];
type JobListItem = Pick<
  JobRow,
  | 'id'
  | 'source'
  | 'title'
  | 'company'
  | 'city'
  | 'salary_text'
  | 'salary_min'
  | 'salary_max'
  | 'tags'
  | 'last_seen_at'
>;

export interface JobFilters {
  q?: string;
  city?: string;
  source?: 'boss' | 'manual' | 'all';
  page?: number;
}

export interface JobListResult {
  jobs: JobListItem[];
  total: number;
  page: number;
  pageSize: number;
  cities: { city: string; count: number }[];
}

export async function searchJobs(filters: JobFilters): Promise<Result<JobListResult>> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return err('未登录');

  await ensureDemoJobsSeeded();

  const page = Math.max(1, filters.page ?? 1);
  const from = (page - 1) * PAGE_SIZE;
  const to = from + PAGE_SIZE - 1;

  let query = supabase
    .from('jobs')
    .select(
      'id,source,title,company,city,salary_text,salary_min,salary_max,tags,last_seen_at',
      { count: 'exact' },
    )
    .neq('status', 'removed')
    .order('last_seen_at', { ascending: false })
    .range(from, to);

  const q = filters.q?.trim();
  if (q) {
    // Postgres OR pattern across title/company/jd_text. ILIKE is good enough at
    // MVP scale; the GIN tsvector index will be wired in once we exceed ~10k jobs.
    const escaped = q.replace(/[%_]/g, (m) => `\\${m}`);
    query = query.or(
      `title.ilike.%${escaped}%,company.ilike.%${escaped}%,jd_text.ilike.%${escaped}%`,
    );
  }
  if (filters.city) query = query.eq('city', filters.city);
  if (filters.source && filters.source !== 'all') query = query.eq('source', filters.source);

  const { data, count, error } = await query;
  if (error) return err(error.message);

  // Distinct cities for the filter dropdown. Cheap aggregate via service role
  // (RLS would force a full scan otherwise; service role uses the index).
  const cities = await fetchCities();

  return ok({
    jobs: (data ?? []) as JobListItem[],
    total: count ?? 0,
    page,
    pageSize: PAGE_SIZE,
    cities,
  });
}

/** Rows from `jobs` passed into the recommendJobs LLM — only real marketplace listings. */
export interface JobPoolCandidateRow {
  id: string;
  title: string;
  company: string;
  city: string | null;
  salary_text: string | null;
  jd_excerpt: string;
}

/** Same order of magnitude as rule-based scoring pool so LLM picks stay alignable with getRecommendedJobs. */
const RECOMMEND_LLM_POOL = 200;

/**
 * Recent active jobs for AI ranking. Prefer user's target cities; if that yields
 * nothing, fall back to all cities so recommendations can still run.
 */
export async function getJobPoolCandidatesForLlm(
  targetCities: string[],
  limit = RECOMMEND_LLM_POOL,
): Promise<Result<JobPoolCandidateRow[]>> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return err('未登录');

  await ensureDemoJobsSeeded();

  const cities = targetCities.map((c) => capitalizeIfNeeded(c.trim())).filter(Boolean);

  async function runQuery(useCities: string[]) {
    let q = supabase
      .from('jobs')
      .select('id,title,company,city,salary_text,jd_text')
      .neq('status', 'removed')
      .order('last_seen_at', { ascending: false })
      .limit(limit);
    if (useCities.length > 0) q = q.in('city', useCities);
    return q;
  }

  let { data, error } = await runQuery(cities);
  if (error) return err(error.message);
  if ((!data || data.length === 0) && cities.length > 0) {
    ({ data, error } = await runQuery([]));
    if (error) return err(error.message);
  }
  if (!data?.length) return ok([]);

  const rows: JobPoolCandidateRow[] = data.map((j) => ({
    id: j.id,
    title: (j.title ?? '').trim() || '未命名岗位',
    company: (j.company ?? '').trim() || '待补充公司',
    city: j.city,
    salary_text: j.salary_text,
    jd_excerpt: (j.jd_text ?? '').slice(0, 400).replace(/\s+/g, ' ').trim(),
  }));
  return ok(rows);
}

/**
 * Personalized job recommendations.
 *
 * Pure rule-based scoring (no LLM call) so this can be called on every list
 * page load without burning tokens:
 *   +5 per target_role keyword hit in title
 *   +3 if city matches one of target_cities
 *   +2 per tech/skill keyword hit in jd_text (capped at 5 hits per job)
 *   +1 if salary range overlaps user's expected range
 *   bonus +2 if jd_parsed_jsonb already exists (better-curated data)
 *
 * Pulls a wider candidate set, scores in JS, returns the top N.
 * For users without intent OR materials yet, returns an empty list and the
 * caller surfaces a "set up to unlock recommendations" hint.
 */
export interface RecommendedJob extends JobListItem {
  score: number;
  matchReasons: string[];
}

const SCORE_TARGET_ROLE = 5;
const SCORE_CITY = 3;
const SCORE_KEYWORD = 2;
const KEYWORD_HIT_CAP = 5;
const SCORE_SALARY = 1;
const SCORE_PARSED_BONUS = 2;
const RECOMMEND_CANDIDATE_POOL = 200;

export async function getRecommendedJobs(limit = 10): Promise<Result<RecommendedJob[]>> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return err('未登录');

  await ensureDemoJobsSeeded();

  const [{ data: intent }, { data: experiences }, { data: projects }] = await Promise.all([
    supabase.from('intents').select('*').eq('user_id', user.id).maybeSingle(),
    supabase
      .from('experiences')
      .select('title,bullets,tags')
      .eq('user_id', user.id),
    supabase.from('projects').select('title,tech,tags').eq('user_id', user.id),
  ]);

  const hasIntent = !!intent && (intent.target_roles?.length ?? 0) > 0;
  const hasMaterial = (experiences?.length ?? 0) > 0 || (projects?.length ?? 0) > 0;
  if (!hasIntent && !hasMaterial) return ok([]);

  // Build keyword set from user materials (techs + tags + significant words from titles).
  const keywords = new Set<string>();
  for (const p of projects ?? []) {
    for (const t of p.tech ?? []) keywords.add(t.toLowerCase());
    for (const t of p.tags ?? []) keywords.add(t.toLowerCase());
  }
  for (const e of experiences ?? []) {
    for (const t of e.tags ?? []) keywords.add(t.toLowerCase());
  }
  // Also pull skills from profile.basics_jsonb if available.
  const { data: profile } = await supabase
    .from('profiles')
    .select('basics_jsonb')
    .eq('user_id', user.id)
    .maybeSingle();
  const skills =
    profile?.basics_jsonb &&
    typeof profile.basics_jsonb === 'object' &&
    'skills' in profile.basics_jsonb
      ? ((profile.basics_jsonb as { skills?: unknown }).skills as string[] | undefined) ?? []
      : [];
  for (const s of skills) keywords.add(s.toLowerCase());

  const targetRoles = (intent?.target_roles ?? []).map((r) => r.toLowerCase());
  const targetCities = new Set((intent?.target_cities ?? []).map((c) => c.toLowerCase()));
  const userMin = intent?.salary_min ?? null;
  const userMax = intent?.salary_max ?? null;

  // Pull a candidate pool (city-filtered when possible to reduce work).
  let q = supabase
    .from('jobs')
    .select(
      'id,source,title,company,city,salary_text,salary_min,salary_max,tags,last_seen_at,jd_text,jd_parsed_jsonb',
    )
    .neq('status', 'removed')
    .order('last_seen_at', { ascending: false })
    .limit(RECOMMEND_CANDIDATE_POOL);
  if (targetCities.size > 0) {
    q = q.in('city', [...targetCities].map((c) => capitalizeIfNeeded(c)));
  }
  const { data: candidates, error } = await q;
  if (error) return err(error.message);
  if (!candidates || candidates.length === 0) return ok([]);

  const scored: RecommendedJob[] = [];
  for (const j of candidates) {
    const reasons: string[] = [];
    let score = 0;

    const titleLc = (j.title ?? '').toLowerCase();
    const jdLc = (j.jd_text ?? '').toLowerCase();

    for (const role of targetRoles) {
      if (role && titleLc.includes(role)) {
        score += SCORE_TARGET_ROLE;
        reasons.push(`目标岗位：${role}`);
        break; // count once
      }
    }

    if (j.city && targetCities.has(j.city.toLowerCase())) {
      score += SCORE_CITY;
      reasons.push(`目标城市：${j.city}`);
    }

    let kwHits = 0;
    const matchedKw: string[] = [];
    for (const kw of keywords) {
      if (kw.length < 2) continue;
      if (jdLc.includes(kw) || titleLc.includes(kw)) {
        kwHits++;
        matchedKw.push(kw);
        if (kwHits >= KEYWORD_HIT_CAP) break;
      }
    }
    if (kwHits > 0) {
      score += SCORE_KEYWORD * kwHits;
      reasons.push(`命中 ${kwHits} 个技能：${matchedKw.slice(0, 3).join(', ')}`);
    }

    if (
      userMin != null &&
      userMax != null &&
      j.salary_min != null &&
      j.salary_max != null &&
      Math.max(userMin, j.salary_min) <= Math.min(userMax, j.salary_max)
    ) {
      score += SCORE_SALARY;
      reasons.push('薪资匹配');
    }

    if (j.jd_parsed_jsonb) score += SCORE_PARSED_BONUS;

    if (score <= 0) continue;
    // Strip jd_text/jd_parsed_jsonb from the response shape we return.
    const { jd_text: _t, jd_parsed_jsonb: _p, ...rest } = j;
    void _t;
    void _p;
    scored.push({ ...(rest as JobListItem), score, matchReasons: reasons });
  }

  scored.sort((a, b) => b.score - a.score);
  return ok(scored.slice(0, limit));
}

function capitalizeIfNeeded(s: string): string {
  // City names are stored as-is; this is a no-op for Chinese strings and
  // keeps Latin city names case-insensitive.
  return s;
}

async function fetchCities(): Promise<{ city: string; count: number }[]> {
  const svc = createServiceClient();
  const { data, error } = await svc
    .from('jobs')
    .select('city')
    .neq('status', 'removed')
    .not('city', 'is', null);
  if (error || !data) return [];
  const counts = new Map<string, number>();
  for (const row of data) {
    const c = row.city as string | null;
    if (!c) continue;
    counts.set(c, (counts.get(c) ?? 0) + 1);
  }
  return [...counts.entries()]
    .map(([city, count]) => ({ city, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 20);
}

export async function getJobDetail(id: string): Promise<Result<JobRow>> {
  if (!z.string().uuid().safeParse(id).success) return err('id 不合法');
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return err('未登录');

  await ensureDemoJobsSeeded();

  const { data, error } = await supabase.from('jobs').select('*').eq('id', id).maybeSingle();
  if (error) return err(error.message);
  if (!data) return err('岗位不存在或已下线');
  return ok(data);
}

/**
 * Lazy-parse a job's JD using the LLM and cache the result in jd_parsed_jsonb.
 * Idempotent: returns the cached parse if it already exists.
 *
 * Service role write because RLS forbids users from mutating the public pool.
 */
export async function parseJobJD(id: string): Promise<Result<JdParsed>> {
  if (!z.string().uuid().safeParse(id).success) return err('id 不合法');
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return err('未登录');

  const { data: job, error } = await supabase
    .from('jobs')
    .select('jd_text,jd_parsed_jsonb,title,company')
    .eq('id', id)
    .maybeSingle();
  if (error || !job) return err(error?.message ?? '岗位不存在');
  if (job.jd_parsed_jsonb) return ok(job.jd_parsed_jsonb as JdParsed);
  if (!job.jd_text || job.jd_text.length < 30) return err('JD 内容过短，无法解析');

  const result = await runPrompt('parseJD', {
    jdText: job.jd_text.slice(0, 8000),
    title: job.title,
    company: job.company,
  });
  if (!result.ok) return err(result.error);

  const parsed = result.data as unknown as JdParsed;
  const svc = createServiceClient();
  const { error: upErr } = await svc
    .from('jobs')
    .update({ jd_parsed_jsonb: parsed })
    .eq('id', id);
  if (upErr) return err(upErr.message);

  revalidatePath(`/jobs/${id}`);
  return ok(parsed);
}

/** When the user only pastes JD body, infer display fields for NOT NULL columns / list UI. */
function inferTitleCompanyFromJd(jd: string): { title: string; company: string } {
  const text = jd.trim().slice(0, 4000);

  const titleMatch =
    text.match(/(?:职位|岗位|工作名称|招聘)[:：]\s*([^\n\r]+)/i) ??
    text.match(/【\s*职位\s*】\s*([^\n\r]+)/);
  let title = titleMatch?.[1]?.trim() ?? '';

  const companyMatch =
    text.match(/(?:公司|企业|单位)[:：]\s*([^\n\r]+)/i) ?? text.match(/【\s*公司\s*】\s*([^\n\r]+)/);
  let company = companyMatch?.[1]?.trim() ?? '';

  if (!title) {
    const firstLine = text
      .split(/\r?\n/)
      .map((l) => l.trim())
      .find((l) => l.length >= 4 && !/^[-=*#\s【\[]/.test(l));
    title = (firstLine ?? '手动导入岗位').slice(0, 120);
  }
  if (!company) company = '待补充公司';

  if (title.length < 2) title = '手动导入岗位';
  if (company.length < 1) company = '待补充公司';

  return { title: title.slice(0, 120), company: company.slice(0, 120) };
}

const manualJobSchema = z.object({
  title: z.string().max(120).default(''),
  company: z.string().max(120).default(''),
  city: z.string().max(40).optional().default(''),
  salary_text: z.string().max(40).optional().default(''),
  jd_text: z.string().min(50, '请粘贴完整 JD（至少 50 字）').max(20000),
  source_url: z.string().url().optional(),
});

export type ManualJobInput = z.infer<typeof manualJobSchema>;

/**
 * Create a job from user-pasted JD text. Used when the scraper isn't available
 * or the user wants a JD from a platform we don't yet support.
 */
export async function createManualJob(
  input: ManualJobInput,
): Promise<Result<{ jobId: string }>> {
  const parsed = manualJobSchema.safeParse(input);
  if (!parsed.success) return err(parsed.error.issues[0]?.message ?? '输入不合法');

  let title = parsed.data.title.trim();
  let company = parsed.data.company.trim();
  if (title.length < 2 || company.length < 1) {
    const inf = inferTitleCompanyFromJd(parsed.data.jd_text);
    if (title.length < 2) title = inf.title;
    if (company.length < 1) company = inf.company;
  }
  if (title.length < 2) title = '手动导入岗位';
  if (company.length < 1) company = '待补充公司';

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return err('未登录');

  // Source ID for manual jobs: stable hash of (user, jd_text). Same user re-pasting
  // the same JD will get the same row back rather than creating a duplicate.
  const sourceId = await hashStable(`${user.id}:${parsed.data.jd_text.slice(0, 500)}`);

  // Use service role to bypass the RLS write restriction on jobs table while
  // tagging the source so we can attribute manual entries back to the user later.
  const svc = createServiceClient();
  const { data, error } = await svc
    .from('jobs')
    .upsert(
      {
        source: 'manual',
        source_id: sourceId,
        source_url: parsed.data.source_url ?? `manual://${sourceId}`,
        title,
        company,
        city: parsed.data.city || null,
        salary_text: parsed.data.salary_text || null,
        jd_text: parsed.data.jd_text,
        tags: ['manual'],
        last_seen_at: new Date().toISOString(),
        status: 'active',
      },
      { onConflict: 'source,source_id' },
    )
    .select('id')
    .single();
  if (error) return err(error.message);

  revalidatePath('/jobs');
  return ok({ jobId: data.id });
}

const urlSchema = z.string().url();

/**
 * Trigger an on-demand scrape of a BOSS URL. Requires the scraper service
 * to be running; surfaces a friendly error if not.
 */
export async function scrapeJobUrl(url: string): Promise<Result<{ jobId: string }>> {
  if (!urlSchema.safeParse(url).success) return err('请输入有效的 URL');
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return err('未登录');

  try {
    const result = await scraper.scrapeUrl(url);
    revalidatePath('/jobs');
    return ok({ jobId: result.jobId });
  } catch (e) {
    if (e instanceof ScraperError) {
      if (!process.env.SCRAPER_BASE_URL) {
        return err('抓取服务尚未配置。先用「粘贴 JD 文本」入口体验。', 'scraper_unavailable');
      }
      return err(`抓取失败：${e.message}`, 'scraper_error');
    }
    return err(e instanceof Error ? e.message : String(e));
  }
}

async function hashStable(input: string): Promise<string> {
  // Web Crypto is available in the Next.js server runtime; avoids pulling in node:crypto.
  const buf = new TextEncoder().encode(input);
  const digest = await crypto.subtle.digest('SHA-256', buf);
  return Array.from(new Uint8Array(digest))
    .slice(0, 12)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}
