'use server';

/**
 * Resume server actions — the heart of the product.
 *
 * Generation pipeline:
 *   1. Pull user materials (profile / experiences / projects / intent)
 *   2. Synthesize "atoms" from experience bullets (real atoms come from the
 *      Sprint 6+ deep-dive interview; for MVP each bullet IS an atom).
 *   3. Ensure the JD has a parsed jsonb (cache in jobs.jd_parsed_jsonb).
 *   4. Call generateResume LLM → ResumeContent
 *   5. Persist to resumes table + return id
 *
 * Editing model: the user can edit any bullet text inline (saveResumeEdits)
 * or ask AI to rewrite a single bullet (regenerateBullet). Manual edits
 * land in user_overrides; the original AI output stays in content_jsonb so
 * we can show diffs / revert.
 */

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { createClient, createServiceClient } from '@/lib/supabase/server';
import { runPrompt } from '@/lib/llm/run';
import { ok, err, type Result } from '@/lib/utils/result';
import { STATUS_LABEL } from '@/actions/application-types';
import { parseJobJD } from '@/actions/jobs';
import { VERSION as GENERATE_VERSION } from '@/lib/llm/prompts/generateResume';
import type {
  ApplicationStatus,
  Database,
  JdParsed,
  ResumeContent,
  ResumeBullet,
  ResumeSection,
} from '@/types/database';

type ExperienceRow = Database['public']['Tables']['experiences']['Row'];
type ProjectRow = Database['public']['Tables']['projects']['Row'];
type ResumeRow = Database['public']['Tables']['resumes']['Row'];

interface SyntheticAtom {
  atom_id: string;
  project_id: string;
  dimension: string;
  raw_text: string;
  metric: { value: number; unit: string } | null;
}

const idSchema = z.string().uuid();

const generateInputSchema = z.object({
  jobId: z.string().uuid(),
  /** Subset of experiences to include. Empty/undefined → use all. */
  selectedExperienceIds: z.array(z.string().uuid()).optional(),
  /** Subset of projects to include. Empty/undefined → use all. */
  selectedProjectIds: z.array(z.string().uuid()).optional(),
  /** Optional baseline resume to seed the generation (for the "派生" flow). */
  baseResumeId: z.string().uuid().optional(),
  /** JD 工作台分组（一母多胎 / 独立全量）。 */
  jdGroupId: z.string().uuid().optional(),
  /** full = 常规；mother = 组内母稿；derived = 基于母稿针对新 JD 再生成。 */
  generationKind: z.enum(['full', 'mother', 'derived']).optional(),
  parentResumeId: z.string().uuid().optional(),
});

export type GenerateResumeInput = z.infer<typeof generateInputSchema>;

export async function generateResumeForJob(
  input: string | GenerateResumeInput,
): Promise<Result<{ resumeId: string }>> {
  // Backwards-compat: callers may still pass a bare jobId string.
  const normalized: GenerateResumeInput =
    typeof input === 'string' ? { jobId: input } : input;
  const parsed = generateInputSchema.safeParse(normalized);
  if (!parsed.success) return err(parsed.error.issues[0]?.message ?? '输入不合法');
  const {
    jobId,
    selectedExperienceIds,
    selectedProjectIds,
    jdGroupId,
    generationKind,
    parentResumeId,
  } = parsed.data;

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return err('未登录');

  // Step 1: gather materials.
  const [
    { data: profile },
    { data: allExperiences },
    { data: allProjects },
    { data: intent },
    { data: job },
  ] = await Promise.all([
    supabase.from('profiles').select('*').eq('user_id', user.id).maybeSingle(),
    supabase
      .from('experiences')
      .select('*')
      .eq('user_id', user.id)
      .order('display_order'),
    supabase.from('projects').select('*').eq('user_id', user.id).order('display_order'),
    supabase.from('intents').select('*').eq('user_id', user.id).maybeSingle(),
    supabase.from('jobs').select('id,title,company,jd_text,jd_parsed_jsonb').eq('id', jobId).maybeSingle(),
  ]);

  if (!job) return err('岗位不存在');
  if (!profile?.name) return err('请先在「我的简历 → 简历素材」完善基础信息');
  if ((!allExperiences || allExperiences.length === 0) && (!allProjects || allProjects.length === 0)) {
    return err('请先在「我的简历 → 简历素材」添加至少一段经历或项目');
  }

  // Apply user selection filter. An empty array means "user explicitly
  // unchecked everything"; undefined means "no selection passed → use all".
  const experiences = selectedExperienceIds
    ? (allExperiences ?? []).filter((e) => selectedExperienceIds.includes(e.id))
    : (allExperiences ?? []);
  const projects = selectedProjectIds
    ? (allProjects ?? []).filter((p) => selectedProjectIds.includes(p.id))
    : (allProjects ?? []);

  if (experiences.length === 0 && projects.length === 0) {
    return err('至少要选择 1 段经历或 1 个项目用于生成');
  }

  // Step 2: synthesize atoms (one per bullet / project summary).
  const atoms = synthesizeAtoms(experiences, projects);

  // Step 3: ensure JD is parsed.
  let jdParsed = (job.jd_parsed_jsonb ?? null) as JdParsed | null;
  if (!jdParsed) {
    const r = await parseJobJD(jobId);
    if (!r.ok) return err(`JD 解析失败：${r.error}`);
    jdParsed = r.data;
  }

  // Skills sourced from profile.basics_jsonb (set during resume import).
  const skills =
    (profile.basics_jsonb &&
      typeof profile.basics_jsonb === 'object' &&
      'skills' in profile.basics_jsonb &&
      Array.isArray((profile.basics_jsonb as { skills?: unknown }).skills) &&
      ((profile.basics_jsonb as { skills: unknown[] }).skills as string[])) ||
    [];

  // Step 4: call LLM.
  const llm = await runPrompt('generateResume', {
    user_profile: {
      name: profile.name ?? '',
      headline: profile.headline ?? '',
      skills,
    },
    user_atoms: atoms,
    user_experiences: experiences.map((e) => ({
      id: e.id,
      title: e.title,
      company: e.company,
      start_date: e.start_date ?? '',
      end_date: e.end_date ?? '',
      bullets: Array.isArray(e.bullets) ? (e.bullets as string[]) : [],
    })),
    user_projects: projects.map((p) => ({
      id: p.id,
      title: p.title,
      summary: p.summary ?? '',
      atom_ids: atoms.filter((a) => a.project_id === p.id).map((a) => a.atom_id),
    })),
    jd_parsed: jdParsed,
    user_intent: {
      cross_tolerance: intent?.cross_tolerance ?? 'medium',
      notes: intent?.notes ?? undefined,
    },
  });
  if (!llm.ok) return err(llm.error);

  const content = llm.data as unknown as ResumeContent;

  // Defensive: stamp bullet IDs if the model omitted them.
  for (const section of content.sections ?? []) {
    for (const bullet of section.bullets ?? []) {
      if (!bullet.id) bullet.id = randomId('b');
    }
  }

  // Step 5: persist.
  const kind = generationKind ?? 'full';
  const { data, error } = await supabase
    .from('resumes')
    .insert({
      user_id: user.id,
      job_id: jobId,
      jd_group_id: jdGroupId ?? null,
      generation_kind: kind,
      parent_resume_id: parentResumeId ?? null,
      jd_snapshot_jsonb: jdParsed,
      content_jsonb: content,
      evidence_map: content.evidence_map ?? {},
      user_overrides: {},
      prompt_version: GENERATE_VERSION,
    })
    .select('id')
    .single();
  if (error) return err(error.message);

  const { error: linkErr } = await supabase.from('resume_job_links').insert({
    resume_id: data.id,
    job_id: jobId,
  });
  const linkDup =
    linkErr &&
    (linkErr.code === '23505' || String(linkErr.message ?? '').toLowerCase().includes('duplicate'));
  const linkMissing =
    linkErr &&
    (String(linkErr.message ?? '').includes('resume_job_links') ||
      String(linkErr.message ?? '').includes('schema cache'));
  if (linkErr && !linkDup && !linkMissing) {
    return err(`简历已保存，但关联 JD 写入失败：${linkErr.message}`);
  }
  // Table not migrated yet: resume row still valid; user can run 0004 and add links on detail page.

  revalidatePath('/resumes');
  revalidatePath('/');
  revalidatePath('/home');
  return ok({ resumeId: data.id });
}

const linkJobsSchema = z.object({
  resumeId: z.string().uuid(),
  jobIds: z.array(z.string().uuid()).min(1).max(24),
});

/**
 * Attach more JD rows to an existing resume (同一简历投多个岗位 / 归类后多 JD).
 */
export async function linkResumeToJobs(
  input: z.infer<typeof linkJobsSchema>,
): Promise<Result<{ linked: number }>> {
  const parsed = linkJobsSchema.safeParse(input);
  if (!parsed.success) return err(parsed.error.issues[0]?.message ?? '输入不合法');
  const { resumeId, jobIds } = parsed.data;
  const unique = [...new Set(jobIds)];

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return err('未登录');

  const { data: resume, error: rErr } = await supabase
    .from('resumes')
    .select('id')
    .eq('id', resumeId)
    .eq('user_id', user.id)
    .maybeSingle();
  if (rErr) return err(rErr.message);
  if (!resume) return err('简历不存在');

  const { data: jobs, error: jErr } = await supabase
    .from('jobs')
    .select('id')
    .in('id', unique)
    .neq('status', 'removed');
  if (jErr) return err(jErr.message);
  const valid = new Set((jobs ?? []).map((j) => j.id));
  if (valid.size === 0) return err('没有有效的岗位 id');

  let linked = 0;
  for (const jobId of unique) {
    if (!valid.has(jobId)) continue;
    const { error } = await supabase.from('resume_job_links').insert({
      resume_id: resumeId,
      job_id: jobId,
    });
    if (!error) linked++;
    else if (
      String(error.message ?? '').includes('resume_job_links') ||
      String(error.message ?? '').includes('schema cache')
    ) {
      return err('请先执行数据库迁移 web/supabase/migrations/0004_resume_job_links.sql');
    } else if (error.code !== '23505' && !String(error.message).toLowerCase().includes('duplicate')) {
      return err(error.message);
    }
  }

  revalidatePath('/resumes');
  revalidatePath(`/resumes/${resumeId}`);
  return ok({ linked });
}

export async function unlinkResumeJob(
  resumeId: string,
  jobId: string,
): Promise<Result<{ removed: true }>> {
  if (!idSchema.safeParse(resumeId).success || !idSchema.safeParse(jobId).success) {
    return err('id 不合法');
  }
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return err('未登录');

  const { data: resume } = await supabase
    .from('resumes')
    .select('id')
    .eq('id', resumeId)
    .eq('user_id', user.id)
    .maybeSingle();
  if (!resume) return err('简历不存在');

  const { error } = await supabase
    .from('resume_job_links')
    .delete()
    .eq('resume_id', resumeId)
    .eq('job_id', jobId);
  if (error) return err(error.message);

  revalidatePath('/resumes');
  revalidatePath(`/resumes/${resumeId}`);
  return ok({ removed: true });
}

export async function getResume(id: string): Promise<Result<ResumeRow>> {
  if (!idSchema.safeParse(id).success) return err('id 不合法');
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return err('未登录');

  const { data, error } = await supabase
    .from('resumes')
    .select('*')
    .eq('id', id)
    .eq('user_id', user.id)
    .maybeSingle();
  if (error) return err(error.message);
  if (!data) return err('简历不存在');
  return ok(data);
}

export type ResumeListItem = {
  id: string;
  job_id: string | null;
  jd_group_id: string | null;
  generation_kind: 'full' | 'mother' | 'derived';
  parent_resume_id: string | null;
  headline: string;
  created_at: string;
  job_title: string | null;
  job_company: string | null;
  /** Distinct JDs linked to this resume (includes primary job_id when present). */
  linked_jobs: { id: string; title: string; company: string }[];
};

export type ResumeListItemWithStatus = ResumeListItem & {
  application: { id: string; status: ApplicationStatus; statusLabel: string } | null;
};

export async function listResumes(): Promise<ResumeListItem[]> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return [];

  const { data } = await supabase
    .from('resumes')
    .select(
      'id,job_id,jd_group_id,generation_kind,parent_resume_id,content_jsonb,created_at,jobs(title,company)',
    )
    .eq('user_id', user.id)
    .order('created_at', { ascending: false })
    .limit(50);

  const rows = data ?? [];
  const resumeIds = rows.map((r) => r.id);
  const linkMap = new Map<string, { id: string; title: string; company: string }[]>();

  if (resumeIds.length > 0) {
    const { data: linkRows, error: lErr } = await supabase
      .from('resume_job_links')
      .select('resume_id, job_id, jobs(id, title, company)')
      .in('resume_id', resumeIds);
    if (
      lErr &&
      (lErr.message?.includes('resume_job_links') || lErr.message?.includes('schema cache'))
    ) {
      // Table not migrated yet — list still works from resumes.job_id only.
    } else if (!lErr && linkRows) {
      for (const row of linkRows) {
        const jid = row.job_id as string;
        const j = row.jobs as { id: string; title: string; company: string } | null;
        if (!j?.id) continue;
        const list = linkMap.get(row.resume_id as string) ?? [];
        if (!list.some((x) => x.id === jid)) {
          list.push({
            id: j.id,
            title: j.title ?? '',
            company: j.company ?? '',
          });
        }
        linkMap.set(row.resume_id as string, list);
      }
    }
  }

  return rows.map((r) => {
    const job = r.jobs as { title: string; company: string } | null;
    const fromLinks = linkMap.get(r.id) ?? [];
    const merged: { id: string; title: string; company: string }[] = [...fromLinks];
    if (r.job_id && job && !merged.some((x) => x.id === r.job_id)) {
      merged.unshift({
        id: r.job_id,
        title: job.title ?? '',
        company: job.company ?? '',
      });
    }
    return {
      id: r.id,
      job_id: r.job_id,
      jd_group_id: (r as { jd_group_id?: string | null }).jd_group_id ?? null,
      generation_kind: ((r as { generation_kind?: string }).generation_kind ?? 'full') as
        | 'full'
        | 'mother'
        | 'derived',
      parent_resume_id: (r as { parent_resume_id?: string | null }).parent_resume_id ?? null,
      headline: ((r.content_jsonb as ResumeContent | null)?.headline ?? '').slice(0, 80),
      created_at: r.created_at,
      job_title: job?.title ?? null,
      job_company: job?.company ?? null,
      linked_jobs: merged,
    };
  });
}

type AppPickRow = {
  id: string;
  resume_id: string | null;
  job_id: string | null;
  status: ApplicationStatus;
  updated_at: string;
};

/** 简历列表 + 关联投递追踪状态（优先 resume_id，其次主岗位 job_id）。 */
export async function listResumesWithApplicationStatus(): Promise<ResumeListItemWithStatus[]> {
  const resumes = await listResumes();
  if (resumes.length === 0) return [];

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return [];

  const resumeIds = new Set(resumes.map((r) => r.id));
  const jobIds = new Set(resumes.map((r) => r.job_id).filter(Boolean) as string[]);

  const { data: apps } = await supabase
    .from('applications')
    .select('id, resume_id, job_id, status, updated_at')
    .eq('user_id', user.id)
    .order('updated_at', { ascending: false });

  const pool = (apps ?? []).filter(
    (a) =>
      (a.resume_id && resumeIds.has(a.resume_id)) || (a.job_id && jobIds.has(a.job_id)),
  ) as AppPickRow[];

  function pickForResume(r: ResumeListItem): AppPickRow | null {
    const byResume = pool.filter((a) => a.resume_id === r.id);
    if (byResume.length) {
      return [...byResume].sort((a, b) => b.updated_at.localeCompare(a.updated_at))[0] ?? null;
    }
    if (r.job_id) {
      const byJob = pool.filter((a) => a.job_id === r.job_id);
      if (byJob.length) {
        return [...byJob].sort((a, b) => b.updated_at.localeCompare(a.updated_at))[0] ?? null;
      }
    }
    return null;
  }

  return resumes.map((r) => {
    const app = pickForResume(r);
    return {
      ...r,
      application: app
        ? {
            id: app.id,
            status: app.status,
            statusLabel: STATUS_LABEL[app.status],
          }
        : null,
    };
  });
}

const editSchema = z.object({
  resumeId: z.string().uuid(),
  /** Map of bullet id -> new text. Empty string deletes the bullet. */
  edits: z.record(z.string(), z.string().max(500)),
  /** Optional new headline. */
  headline: z.string().max(120).optional(),
});

export async function saveResumeEdits(input: z.infer<typeof editSchema>): Promise<Result<{ saved: true }>> {
  const parsed = editSchema.safeParse(input);
  if (!parsed.success) return err('输入不合法');
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return err('未登录');

  const { data: row, error } = await supabase
    .from('resumes')
    .select('content_jsonb,user_overrides')
    .eq('id', parsed.data.resumeId)
    .eq('user_id', user.id)
    .maybeSingle();
  if (error || !row) return err(error?.message ?? '简历不存在');

  const content = row.content_jsonb as ResumeContent;
  const overrides = (row.user_overrides as Record<string, string>) ?? {};

  if (parsed.data.headline !== undefined) content.headline = parsed.data.headline;

  for (const section of content.sections ?? []) {
    section.bullets = section.bullets
      .map((b) => {
        if (!(b.id in parsed.data.edits)) return b;
        const next = parsed.data.edits[b.id];
        if (next === '') return null;
        if (next !== b.text) overrides[b.id] = next;
        return { ...b, text: next };
      })
      .filter((b): b is ResumeBullet => b !== null);
  }

  const { error: upErr } = await supabase
    .from('resumes')
    .update({ content_jsonb: content, user_overrides: overrides })
    .eq('id', parsed.data.resumeId)
    .eq('user_id', user.id);
  if (upErr) return err(upErr.message);

  revalidatePath(`/resumes/${parsed.data.resumeId}`);
  return ok({ saved: true });
}

export async function deleteResume(id: string): Promise<Result<{ deleted: true }>> {
  if (!idSchema.safeParse(id).success) return err('id 不合法');
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return err('未登录');

  const { error } = await supabase.from('resumes').delete().eq('id', id).eq('user_id', user.id);
  if (error) return err(error.message);
  revalidatePath('/resumes');
  return ok({ deleted: true });
}

// ─── Helpers ──────────────────────────────────────────────────

function synthesizeAtoms(experiences: ExperienceRow[], projects: ProjectRow[]): SyntheticAtom[] {
  const atoms: SyntheticAtom[] = [];

  for (const exp of experiences) {
    const bullets = Array.isArray(exp.bullets) ? (exp.bullets as string[]) : [];
    bullets.forEach((b, i) => {
      if (!b.trim()) return;
      atoms.push({
        atom_id: `exp_${exp.id}_b${i}`,
        project_id: exp.id, // experiences play the role of "project" for citation purposes
        dimension: guessDimension(b),
        raw_text: b,
        metric: extractMetric(b),
      });
    });
  }

  for (const proj of projects) {
    if (proj.summary?.trim()) {
      atoms.push({
        atom_id: `proj_${proj.id}_summary`,
        project_id: proj.id,
        dimension: 'business',
        raw_text: proj.summary,
        metric: extractMetric(proj.summary),
      });
    }
    if (proj.tech?.length) {
      atoms.push({
        atom_id: `proj_${proj.id}_tech`,
        project_id: proj.id,
        dimension: 'data_tool',
        raw_text: `技术栈：${proj.tech.join(', ')}`,
        metric: null,
      });
    }
  }

  return atoms;
}

function guessDimension(text: string): string {
  if (/(主导|负责|owner|leader)/i.test(text)) return 'goal';
  if (/(\d+%|提升|降低|节省|增长)/.test(text)) return 'outcome';
  if (/(协作|跨部门|对接|沟通)/.test(text)) return 'collab';
  if (/(架构|设计|搭建|实现)/.test(text)) return 'method';
  return 'business';
}

function extractMetric(text: string): { value: number; unit: string } | null {
  const m = text.match(/(\d+(?:\.\d+)?)(%|倍|万|w|k|K|个|人|s|ms|h|天|周|月)/);
  if (!m) return null;
  return { value: Number(m[1]), unit: m[2] };
}

function randomId(prefix: string): string {
  return `${prefix}_${Math.random().toString(36).slice(2, 10)}`;
}
