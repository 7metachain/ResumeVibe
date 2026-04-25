'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { createClient } from '@/lib/supabase/server';
import { ok, err, type Result } from '@/lib/utils/result';
import type { ResumeContent } from '@/types/database';

export type WorkspaceJobRow = {
  jobId: string;
  title: string;
  city: string | null;
  status: 'pending' | 'generated';
  resumes: { id: string; generationKind: 'full' | 'mother' | 'derived' }[];
};

export type WorkspaceCompanyCard = {
  groupId: string;
  displayCompany: string;
  companyKey: string;
  strategy: 'mother_cluster' | 'independent_each';
  jobs: WorkspaceJobRow[];
};

export type UngroupedResumeRow = {
  id: string;
  headline: string;
  created_at: string;
  job_title: string | null;
  generation_kind: 'full' | 'mother' | 'derived';
};

type ShortlistJobRow = {
  id: string;
  title: string;
  company: string;
  city: string | null;
};

function companyKeyFromJob(j: ShortlistJobRow): string {
  return (j.company ?? '').trim().toLowerCase() || '__unknown__';
}

function displayCompanyFromJob(j: ShortlistJobRow): string {
  return (j.company ?? '').trim() || '未填写公司';
}

/**
 * 与「待投」同步 JD 分组：移出已不在待投的岗位、删掉空组、把新待投按公司归入已有组或新建组。
 * 新建组时：同批同司 ≥2 条 → 默认一母多胎，否则独立全量；已有组不自动改策略（用户可手动改）。
 */
export async function syncJdGroupsFromShortlist(): Promise<void> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return;

  const { data: saved, error: sErr } = await supabase
    .from('saved_apply_jobs')
    .select('job_id, jobs(id,title,company,city)')
    .eq('user_id', user.id);
  if (sErr) return;

  const jobs: ShortlistJobRow[] = [];
  for (const row of saved ?? []) {
    const j = row.jobs as ShortlistJobRow | null;
    if (!j?.id) continue;
    jobs.push(j);
  }
  const savedJobIds = new Set(jobs.map((j) => j.id));

  const { data: groups, error: gErr } = await supabase
    .from('resume_jd_groups')
    .select('id, display_company, company_key, strategy')
    .eq('user_id', user.id);
  if (gErr) return;

  const groupList = groups ?? [];
  const groupIds = groupList.map((g) => g.id);

  type GjRow = { group_id: string; job_id: string };
  let gjRows: GjRow[] = [];
  if (groupIds.length > 0) {
    const { data: gj } = await supabase
      .from('resume_jd_group_jobs')
      .select('group_id, job_id')
      .in('group_id', groupIds);
    gjRows = (gj ?? []) as GjRow[];
  }

  for (const row of gjRows) {
    if (savedJobIds.has(row.job_id)) continue;
    await supabase
      .from('resume_jd_group_jobs')
      .delete()
      .match({ group_id: row.group_id, job_id: row.job_id });
  }

  const { data: gjAfter } =
    groupIds.length > 0
      ? await supabase.from('resume_jd_group_jobs').select('group_id').in('group_id', groupIds)
      : { data: [] as { group_id: string }[] };
  const countByGroup = new Map<string, number>();
  for (const r of gjAfter ?? []) {
    const gid = r.group_id as string;
    countByGroup.set(gid, (countByGroup.get(gid) ?? 0) + 1);
  }
  for (const g of groupList) {
    if ((countByGroup.get(g.id) ?? 0) === 0) {
      await supabase.from('resume_jd_groups').delete().eq('id', g.id);
    }
  }

  const { data: groups2 } = await supabase
    .from('resume_jd_groups')
    .select('id, display_company, company_key, strategy')
    .eq('user_id', user.id);
  const groupList2 = groups2 ?? [];
  const groupIds2 = groupList2.map((g) => g.id);
  const groupByKey = new Map(groupList2.map((g) => [g.company_key, g]));

  let gjRows2: GjRow[] = [];
  if (groupIds2.length > 0) {
    const { data: gj2 } = await supabase
      .from('resume_jd_group_jobs')
      .select('group_id, job_id')
      .in('group_id', groupIds2);
    gjRows2 = (gj2 ?? []) as GjRow[];
  }
  const assigned = new Set(gjRows2.map((r) => r.job_id));
  const unassigned = jobs.filter((j) => !assigned.has(j.id));
  if (unassigned.length === 0) return;

  const byKey = new Map<string, ShortlistJobRow[]>();
  for (const j of unassigned) {
    const key = companyKeyFromJob(j);
    const arr = byKey.get(key) ?? [];
    arr.push(j);
    byKey.set(key, arr);
  }

  for (const [key, list] of byKey) {
    const existing = groupByKey.get(key);
    if (existing?.id) {
      const rows = list.map((j) => ({ group_id: existing.id, job_id: j.id }));
      const { error: insErr } = await supabase.from('resume_jd_group_jobs').insert(rows);
      if (insErr && !String(insErr.message).includes('duplicate')) {
        continue;
      }
      continue;
    }

    const display = displayCompanyFromJob(list[0]);
    const strategy = list.length >= 2 ? 'mother_cluster' : 'independent_each';
    const { data: g, error: ngErr } = await supabase
      .from('resume_jd_groups')
      .insert({
        user_id: user.id,
        display_company: display,
        company_key: key,
        strategy,
      })
      .select('id')
      .single();
    if (ngErr || !g?.id) continue;
    const rows = list.map((j) => ({ group_id: g.id, job_id: j.id }));
    const { error: jErr } = await supabase.from('resume_jd_group_jobs').insert(rows);
    if (jErr && !String(jErr.message).includes('duplicate')) {
      await supabase.from('resume_jd_groups').delete().eq('id', g.id);
    }
  }
}

export async function listResumeWorkspaceDashboard(): Promise<{
  groups: WorkspaceCompanyCard[];
  ungroupedResumes: UngroupedResumeRow[];
  hasShortlist: boolean;
}> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return { groups: [], ungroupedResumes: [], hasShortlist: false };
  }

  const { count: shortCount } = await supabase
    .from('saved_apply_jobs')
    .select('job_id', { count: 'exact', head: true })
    .eq('user_id', user.id);
  const hasShortlist = (shortCount ?? 0) > 0;

  await syncJdGroupsFromShortlist();

  const { data: groups, error: gErr } = await supabase
    .from('resume_jd_groups')
    .select('id,display_company,company_key,strategy')
    .eq('user_id', user.id)
    .order('display_company', { ascending: true });

  if (gErr && (gErr.message?.includes('resume_jd_groups') || gErr.message?.includes('schema cache'))) {
    const ungrouped = await fetchUngroupedResumes(supabase, user.id);
    return { groups: [], ungroupedResumes: ungrouped, hasShortlist };
  }

  const groupList = groups ?? [];
  if (groupList.length === 0) {
    const ungrouped = await fetchUngroupedResumes(supabase, user.id);
    return { groups: [], ungroupedResumes: ungrouped, hasShortlist };
  }

  const groupIds = groupList.map((g) => g.id);
  const { data: gjRows } = await supabase
    .from('resume_jd_group_jobs')
    .select('group_id, job_id, jobs(id,title,company,city)')
    .in('group_id', groupIds);

  const { data: resumeRows } = await supabase
    .from('resumes')
    .select('id,job_id,jd_group_id,generation_kind,content_jsonb')
    .eq('user_id', user.id);

  const resumeIds = (resumeRows ?? []).map((r) => r.id);
  const linkByResume = new Map<string, string[]>();
  if (resumeIds.length > 0) {
    const { data: links } = await supabase
      .from('resume_job_links')
      .select('resume_id, job_id')
      .in('resume_id', resumeIds);
    for (const l of links ?? []) {
      const rid = l.resume_id as string;
      const jid = l.job_id as string;
      const arr = linkByResume.get(rid) ?? [];
      arr.push(jid);
      linkByResume.set(rid, arr);
    }
  }

  function resumesForJob(jobId: string) {
    const out: { id: string; generationKind: 'full' | 'mother' | 'derived' }[] = [];
    const seen = new Set<string>();
    for (const r of resumeRows ?? []) {
      const kind = (r.generation_kind ?? 'full') as 'full' | 'mother' | 'derived';
      if (r.job_id === jobId && !seen.has(r.id)) {
        seen.add(r.id);
        out.push({ id: r.id, generationKind: kind });
      }
      const extra = linkByResume.get(r.id) ?? [];
      if (extra.includes(jobId) && !seen.has(r.id)) {
        seen.add(r.id);
        out.push({ id: r.id, generationKind: kind });
      }
    }
    return out;
  }

  const cards: WorkspaceCompanyCard[] = [];
  for (const g of groupList) {
    const jobsInGroup = (gjRows ?? []).filter((row) => row.group_id === g.id);
    const jobs: WorkspaceJobRow[] = [];
    for (const row of jobsInGroup) {
      const j = row.jobs as { id: string; title: string; company: string; city: string | null } | null;
      if (!j?.id) continue;
      const rs = resumesForJob(j.id);
      jobs.push({
        jobId: j.id,
        title: j.title ?? '',
        city: j.city,
        status: rs.length > 0 ? 'generated' : 'pending',
        resumes: rs,
      });
    }
    jobs.sort((a, b) => a.title.localeCompare(b.title, 'zh-CN'));
    cards.push({
      groupId: g.id,
      displayCompany: g.display_company,
      companyKey: g.company_key,
      strategy: g.strategy as 'mother_cluster' | 'independent_each',
      jobs,
    });
  }

  const ungrouped = await fetchUngroupedResumes(supabase, user.id);
  return { groups: cards, ungroupedResumes: ungrouped, hasShortlist };
}

async function fetchUngroupedResumes(
  supabase: Awaited<ReturnType<typeof createClient>>,
  userId: string,
): Promise<UngroupedResumeRow[]> {
  const { data, error } = await supabase
    .from('resumes')
    .select('id,job_id,jd_group_id,generation_kind,content_jsonb,created_at,jobs(title)')
    .eq('user_id', userId)
    .is('jd_group_id', null)
    .order('created_at', { ascending: false })
    .limit(30);
  if (error) {
    const m = error.message ?? '';
    if (
      m.includes('jd_group_id') ||
      m.includes('generation_kind') ||
      m.includes('schema cache') ||
      m.includes('does not exist')
    ) {
      return [];
    }
    return [];
  }
  return (data ?? []).map((r) => ({
    id: r.id,
    headline: ((r.content_jsonb as ResumeContent | null)?.headline ?? '').slice(0, 80),
    created_at: r.created_at,
    job_title: (r.jobs as { title: string } | null)?.title ?? null,
    generation_kind: (r.generation_kind ?? 'full') as 'full' | 'mother' | 'derived',
  }));
}

const updateGroupStrategySchema = z.object({
  groupId: z.string().uuid(),
  strategy: z.enum(['mother_cluster', 'independent_each']),
});

/** 按公司调整 JD 分组策略：微调派生 vs 每岗全量。 */
export async function updateResumeJdGroupStrategy(
  input: z.infer<typeof updateGroupStrategySchema>,
): Promise<Result<{ updated: true }>> {
  const parsed = updateGroupStrategySchema.safeParse(input);
  if (!parsed.success) return err(parsed.error.issues[0]?.message ?? '输入不合法');

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return err('未登录');

  const { error } = await supabase
    .from('resume_jd_groups')
    .update({ strategy: parsed.data.strategy })
    .eq('id', parsed.data.groupId)
    .eq('user_id', user.id);

  if (error) return err(error.message);
  revalidatePath('/resumes');
  return ok({ updated: true });
}

const moveJobSchema = z.object({
  jobId: z.string().uuid(),
  toGroupId: z.string().uuid(),
});

/** 将一条待投 JD 从当前分组移到另一分组；源分组若为空会被删除。 */
export async function moveResumeJdGroupJob(
  input: z.infer<typeof moveJobSchema>,
): Promise<Result<{ moved: true }>> {
  const parsed = moveJobSchema.safeParse(input);
  if (!parsed.success) return err(parsed.error.issues[0]?.message ?? '输入不合法');

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return err('未登录');

  const { data: userGroups } = await supabase
    .from('resume_jd_groups')
    .select('id')
    .eq('user_id', user.id);
  const ids = (userGroups ?? []).map((g) => g.id);
  if (!ids.includes(parsed.data.toGroupId)) return err('目标分组不存在');

  if (ids.length > 0) {
    await supabase
      .from('resume_jd_group_jobs')
      .delete()
      .eq('job_id', parsed.data.jobId)
      .in('group_id', ids);
  }

  const { error: insErr } = await supabase.from('resume_jd_group_jobs').insert({
    group_id: parsed.data.toGroupId,
    job_id: parsed.data.jobId,
  });
  if (insErr) return err(insErr.message);

  for (const gid of ids) {
    const { count } = await supabase
      .from('resume_jd_group_jobs')
      .select('job_id', { count: 'exact', head: true })
      .eq('group_id', gid);
    if ((count ?? 0) === 0) {
      await supabase.from('resume_jd_groups').delete().eq('id', gid);
    }
  }

  revalidatePath('/resumes');
  return ok({ moved: true });
}

const createGroupWithJobSchema = z.object({
  jobId: z.string().uuid(),
  displayCompany: z.string().min(1).max(200),
});

/** 新建一个公司分组（独立全量默认）并把该 JD 移入；若 company_key 与已有分组冲突则失败。 */
export async function createResumeJdGroupWithJob(
  input: z.infer<typeof createGroupWithJobSchema>,
): Promise<Result<{ groupId: string }>> {
  const parsed = createGroupWithJobSchema.safeParse(input);
  if (!parsed.success) return err(parsed.error.issues[0]?.message ?? '输入不合法');

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return err('未登录');

  const display = parsed.data.displayCompany.trim();
  const key = display.toLowerCase() || '__manual__';

  const { data: dup } = await supabase
    .from('resume_jd_groups')
    .select('id')
    .eq('user_id', user.id)
    .eq('company_key', key)
    .maybeSingle();
  if (dup?.id) {
    return err('已存在相同标识的分组，请用「移到其它分组」移入已有卡片。');
  }

  const { data: userGroups } = await supabase
    .from('resume_jd_groups')
    .select('id')
    .eq('user_id', user.id);
  const ids = (userGroups ?? []).map((g) => g.id);

  if (ids.length > 0) {
    await supabase
      .from('resume_jd_group_jobs')
      .delete()
      .eq('job_id', parsed.data.jobId)
      .in('group_id', ids);
  }

  const { data: g, error: gErr } = await supabase
    .from('resume_jd_groups')
    .insert({
      user_id: user.id,
      display_company: display,
      company_key: key,
      strategy: 'independent_each',
    })
    .select('id')
    .single();
  if (gErr || !g?.id) return err(gErr?.message ?? '创建失败');

  const { error: ljErr } = await supabase.from('resume_jd_group_jobs').insert({
    group_id: g.id,
    job_id: parsed.data.jobId,
  });
  if (ljErr) {
    await supabase.from('resume_jd_groups').delete().eq('id', g.id);
    return err(ljErr.message);
  }

  for (const gid of ids) {
    const { count } = await supabase
      .from('resume_jd_group_jobs')
      .select('job_id', { count: 'exact', head: true })
      .eq('group_id', gid);
    if ((count ?? 0) === 0) {
      await supabase.from('resume_jd_groups').delete().eq('id', gid);
    }
  }

  revalidatePath('/resumes');
  return ok({ groupId: g.id });
}

/** 同一分组内是否已有「母简历」行（用于生成页默认派生）。 */
export async function findMotherResumeInGroup(
  groupId: string,
): Promise<{ id: string } | null> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const { data } = await supabase
    .from('resumes')
    .select('id')
    .eq('user_id', user.id)
    .eq('jd_group_id', groupId)
    .eq('generation_kind', 'mother')
    .order('created_at', { ascending: true })
    .limit(1)
    .maybeSingle();
  return data?.id ? { id: data.id } : null;
}
