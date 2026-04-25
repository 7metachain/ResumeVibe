'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { createClient } from '@/lib/supabase/server';
import { runPrompt } from '@/lib/llm/run';
import { mergeJobRecsIntoBasics } from '@/lib/job-recs-cache';
import { ok, err, type Result } from '@/lib/utils/result';
import type {
  RecommendJobsItem,
  RecommendJobsOutput,
} from '@/lib/llm/prompts/recommendJobs';
import { getJobPoolCandidatesForLlm, getRecommendedJobs, type JobPoolCandidateRow } from '@/actions/jobs';

const intentSchema = z.object({
  target_roles: z.array(z.string().max(60)).max(10),
  target_cities: z.array(z.string().max(40)).max(10),
  salary_min: z.number().int().nonnegative().max(1000).nullable(),
  salary_max: z.number().int().nonnegative().max(1000).nullable(),
  cross_tolerance: z.enum(['low', 'medium', 'high']),
  exclude_companies: z.array(z.string().max(80)).max(20).default([]),
  notes: z.string().max(1000).default(''),
});

export type IntentInput = z.infer<typeof intentSchema>;

export async function saveIntent(input: IntentInput): Promise<Result<{ saved: true }>> {
  const parsed = intentSchema.safeParse(input);
  if (!parsed.success) return err(parsed.error.issues[0]?.message ?? '输入不合法');

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return err('未登录');

  const { error } = await supabase.from('intents').upsert({
    user_id: user.id,
    target_roles: parsed.data.target_roles,
    target_cities: parsed.data.target_cities,
    salary_min: parsed.data.salary_min,
    salary_max: parsed.data.salary_max,
    cross_tolerance: parsed.data.cross_tolerance,
    exclude_companies: parsed.data.exclude_companies,
    notes: parsed.data.notes,
    updated_at: new Date().toISOString(),
  });
  if (error) return err(error.message);

  revalidatePath('/onboarding');
  revalidatePath('/onboarding/intent');
  revalidatePath('/resumes');
  revalidatePath('/');
  revalidatePath('/home');
  revalidatePath('/jobs');
  revalidatePath('/onboarding/recommendations');
  return ok({ saved: true });
}

/** PRD 0.3：推荐步结束（含「跳过」），解锁全站。 */
export async function completeRecommendationsOnboardingStep(): Promise<Result<{ completed: true }>> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return err('未登录');

  const { data: intent, error: fetchErr } = await supabase
    .from('intents')
    .select('user_id')
    .eq('user_id', user.id)
    .maybeSingle();
  if (fetchErr) return err(fetchErr.message);
  if (!intent) return err('请先完成求职意图');

  const { error } = await supabase
    .from('intents')
    .update({
      recommendations_onboarding_completed_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    })
    .eq('user_id', user.id);
  if (error) {
    const m = error.message ?? '';
    if (m.includes('recommendations_onboarding') || m.includes('schema cache')) {
      return err('请先执行数据库迁移 web/supabase/migrations/0009_intents_recommendations_onboarding.sql');
    }
    return err(error.message);
  }

  revalidatePath('/onboarding');
  revalidatePath('/home');
  revalidatePath('/jobs');
  return ok({ completed: true });
}

/**
 * Persist AI job picks (real `jobs` rows + rationale) into `profiles.basics_jsonb.job_direction_recs_cache`
 * so `/jobs` and materials can show them beside the marketplace.
 */
export async function saveJobRecommendationsCache(
  data: RecommendJobsOutput,
): Promise<Result<{ saved: true }>> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return err('未登录');

  const { data: existing } = await supabase
    .from('profiles')
    .select('basics_jsonb')
    .eq('user_id', user.id)
    .maybeSingle();

  const merged = mergeJobRecsIntoBasics(existing?.basics_jsonb, data);
  const { error } = await supabase.from('profiles').update({ basics_jsonb: merged }).eq('user_id', user.id);
  if (error) return err(error.message);

  revalidatePath('/jobs');
  revalidatePath('/resumes');
  revalidatePath('/');
  revalidatePath('/home');
  return ok({ saved: true });
}

/**
 * Rank real openings from `jobs` via LLM + rule-based padding. Every returned row
 * links to an existing job id. Call `saveJobRecommendationsCache` from the client
 * when you want the result to appear on `/jobs` or materials.
 */
export async function getJobRecommendations(): Promise<Result<RecommendJobsOutput>> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return err('未登录');

  const [{ data: intent }, { data: experiences }, { data: projects }] = await Promise.all([
    supabase.from('intents').select('*').eq('user_id', user.id).maybeSingle(),
    supabase
      .from('experiences')
      .select('title,company,bullets')
      .eq('user_id', user.id)
      .order('display_order'),
    supabase
      .from('projects')
      .select('title,summary,role,tech')
      .eq('user_id', user.id)
      .order('display_order'),
  ]);

  if (!intent) return err('请先填写求职意图');

  const atomsSummary = buildAtomsSummary(experiences ?? [], projects ?? []);
  if (!atomsSummary) return err('请先上传简历或填写至少一段经历');

  const pool = await getJobPoolCandidatesForLlm(intent.target_cities ?? []);
  if (!pool.ok) return pool;
  if (pool.data.length === 0) {
    return err(
      '当前岗位池里还没有可推荐的在线职位。请先到「岗位市场」粘贴或导入 JD，积累岗位池后再生成推荐。',
    );
  }

  const byId = new Map(pool.data.map((j) => [j.id, j]));
  const llm = await runPrompt('recommendJobs', {
    atomsSummary,
    intent: {
      target_roles: intent.target_roles,
      target_cities: intent.target_cities ?? [],
      cross_tolerance: intent.cross_tolerance,
      notes: intent.notes ?? undefined,
    },
    candidate_jobs: pool.data,
  });
  if (!llm.ok) return llm;

  const raw = (llm.data as { recommendations?: unknown }).recommendations;
  const llmRows = Array.isArray(raw)
    ? raw.filter(
        (x): x is LlmPickRow =>
          !!x &&
          typeof x === 'object' &&
          typeof (x as { job_id?: string }).job_id === 'string' &&
          typeof (x as { type?: string }).type === 'string' &&
          typeof (x as { match_score?: number }).match_score === 'number' &&
          typeof (x as { why?: string }).why === 'string' &&
          Array.isArray((x as { suggested_keywords?: string[] }).suggested_keywords),
      )
    : [];

  return finalizeRecommendationsFromPool(llmRows, byId);
}

type LlmPickRow = {
  job_id: string;
  type: 'high_match' | 'cross_field' | 'stretch';
  match_score: number;
  why: string;
  suggested_keywords: string[];
};

function clampType(t: string): LlmPickRow['type'] {
  if (t === 'high_match' || t === 'cross_field' || t === 'stretch') return t;
  return 'cross_field';
}

function toItem(
  row: JobPoolCandidateRow,
  type: LlmPickRow['type'],
  match_score: number,
  why: string,
  suggested_keywords: string[],
): RecommendJobsItem {
  return {
    job_id: row.id,
    job_title: row.title,
    job_company: row.company,
    job_city: row.city,
    job_salary_text: row.salary_text,
    type,
    match_score,
    why,
    suggested_keywords,
  };
}

async function finalizeRecommendationsFromPool(
  llmRows: LlmPickRow[],
  byId: Map<string, JobPoolCandidateRow>,
): Promise<Result<RecommendJobsOutput>> {
  const out: RecommendJobsItem[] = [];
  const seen = new Set<string>();

  for (const r of llmRows) {
    if (out.length >= 5) break;
    const row = byId.get(r.job_id);
    if (!row || seen.has(r.job_id)) continue;
    seen.add(r.job_id);
    out.push(
      toItem(row, clampType(r.type), r.match_score, r.why, r.suggested_keywords.slice(0, 8)),
    );
  }

  if (out.length < 5) {
    const scored = await getRecommendedJobs(24);
    if (scored.ok) {
      for (const j of scored.data) {
        if (out.length >= 5) break;
        if (seen.has(j.id)) continue;
        const row = byId.get(j.id);
        if (!row) continue;
        seen.add(j.id);
        out.push(
          toItem(row, 'high_match', 0.72, `根据你的求职意图与素材：${j.matchReasons.join('；')}`, [
            j.title.slice(0, 24),
          ]),
        );
      }
    }
  }

  if (out.length < 5) {
    for (const c of byId.values()) {
      if (out.length >= 5) break;
      if (seen.has(c.id)) continue;
      seen.add(c.id);
      out.push(
        toItem(
          c,
          'cross_field',
          0.48,
          `岗位池中最近上线的「${c.title}」@${c.company}，可点开 JD 对照你的经历判断是否投递。`,
          [c.title.slice(0, 20), c.company.slice(0, 16)].filter(Boolean),
        ),
      );
    }
  }

  if (out.length === 0) {
    return err('未能从当前岗位池生成推荐，请稍后再试或扩充岗位池。');
  }
  return ok({ recommendations: out });
}

type ExperienceDigest = { title: string; company: string; bullets: unknown };
type ProjectDigest = { title: string; summary: string | null; role: string | null; tech: string[] };

function buildAtomsSummary(experiences: ExperienceDigest[], projects: ProjectDigest[]): string {
  const expLines = experiences
    .filter((e) => e.title)
    .slice(0, 5)
    .map((e) => {
      const bullets = Array.isArray(e.bullets) ? (e.bullets as string[]).slice(0, 3) : [];
      return `- ${e.company} · ${e.title}\n  ${bullets.join('\n  ')}`;
    })
    .join('\n');

  const projLines = projects
    .filter((p) => p.title)
    .slice(0, 5)
    .map((p) => {
      const tech = (p.tech ?? []).slice(0, 8).join('/');
      return `- ${p.title}（${p.role ?? '—'}）：${p.summary ?? ''} 技术栈：${tech}`;
    })
    .join('\n');

  if (!expLines && !projLines) return '';

  return [expLines && `## 经历\n${expLines}`, projLines && `## 项目\n${projLines}`]
    .filter(Boolean)
    .join('\n\n');
}
