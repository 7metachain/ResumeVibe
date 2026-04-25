'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { createClient } from '@/lib/supabase/server';
import { ok, err, type Result } from '@/lib/utils/result';
import type { Database } from '@/types/database';

type JobListItem = Pick<
  Database['public']['Tables']['jobs']['Row'],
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

const JOB_SELECT =
  'id,source,title,company,city,salary_text,salary_min,salary_max,tags,last_seen_at' as const;

/**
 * Jobs the user marked as「待投」on the job market page, newest first.
 */
export async function listSavedApplyJobs(): Promise<Result<JobListItem[]>> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return err('未登录');

  const { data: rows, error } = await supabase
    .from('saved_apply_jobs')
    .select('job_id, created_at')
    .eq('user_id', user.id)
    .order('created_at', { ascending: false });
  if (error) return err(error.message);
  if (!rows?.length) return ok([]);

  const ids = rows.map((r) => r.job_id);
  const { data: jobs, error: jErr } = await supabase
    .from('jobs')
    .select(JOB_SELECT)
    .in('id', ids)
    .neq('status', 'removed');
  if (jErr) return err(jErr.message);
  const map = new Map((jobs ?? []).map((j) => [j.id, j as JobListItem]));
  const ordered = ids.map((id) => map.get(id)).filter((j): j is JobListItem => !!j);
  return ok(ordered);
}

export async function addJobToApplyShortlist(jobId: string): Promise<Result<{ saved: true }>> {
  const idParse = z.string().uuid().safeParse(jobId);
  if (!idParse.success) return err('岗位 id 不合法');

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return err('未登录');

  const { data: job, error: jobErr } = await supabase
    .from('jobs')
    .select('id')
    .eq('id', jobId)
    .neq('status', 'removed')
    .maybeSingle();
  if (jobErr) return err(jobErr.message);
  if (!job) return err('岗位不存在或已下线');

  const { error } = await supabase.from('saved_apply_jobs').insert({
    user_id: user.id,
    job_id: jobId,
  });
  if (error) {
    const code = String(error.code ?? '');
    const msg = (error.message ?? '').toLowerCase();
    const isDup =
      code === '23505' || msg.includes('duplicate') || msg.includes('unique') || msg.includes('already exists');
    if (isDup) {
      revalidatePath('/jobs');
      return ok({ saved: true });
    }
    if (msg.includes('saved_apply_jobs') && (msg.includes('does not exist') || msg.includes('schema cache'))) {
      return err('待投列表数据表尚未创建：请在 Supabase SQL Editor 执行 web/supabase/migrations/0002_saved_apply_jobs.sql。');
    }
    if (msg.includes('permission denied') || msg.includes('row-level security')) {
      return err('没有写入权限：请确认已在 Supabase 执行 0002（内含 GRANT 与 RLS）。');
    }
    return err(error.message || '保存失败');
  }
  revalidatePath('/jobs');
  return ok({ saved: true });
}

const jobIdsSchema = z.array(z.string().uuid()).max(30);

/** 批量加入待投（PRD 0.3）；重复 job 静默跳过。 */
export async function batchAddJobsToApplyShortlist(
  jobIds: string[],
): Promise<Result<{ added: number; skipped: number }>> {
  const parsed = jobIdsSchema.safeParse(jobIds);
  if (!parsed.success) return err(parsed.error.issues[0]?.message ?? '岗位列表不合法');
  const unique = [...new Set(parsed.data)];
  if (unique.length === 0) return ok({ added: 0, skipped: 0 });

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return err('未登录');

  const { data: jobs, error: jErr } = await supabase
    .from('jobs')
    .select('id')
    .in('id', unique)
    .neq('status', 'removed');
  if (jErr) return err(jErr.message);
  const validIds = new Set((jobs ?? []).map((j) => j.id as string));
  let added = 0;
  let skipped = 0;
  for (const jobId of unique) {
    if (!validIds.has(jobId)) {
      skipped += 1;
      continue;
    }
    const { error } = await supabase.from('saved_apply_jobs').insert({
      user_id: user.id,
      job_id: jobId,
    });
    if (error) {
      const msg = (error.message ?? '').toLowerCase();
      const code = String(error.code ?? '');
      const isDup =
        code === '23505' || msg.includes('duplicate') || msg.includes('unique') || msg.includes('already exists');
      if (isDup) skipped += 1;
      else return err(error.message || '保存失败');
    } else {
      added += 1;
    }
  }
  revalidatePath('/jobs');
  revalidatePath('/onboarding/recommendations');
  revalidatePath('/resumes');
  return ok({ added, skipped });
}

export async function removeJobFromApplyShortlist(jobId: string): Promise<Result<{ removed: true }>> {
  const idParse = z.string().uuid().safeParse(jobId);
  if (!idParse.success) return err('岗位 id 不合法');

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return err('未登录');

  const { error } = await supabase
    .from('saved_apply_jobs')
    .delete()
    .eq('user_id', user.id)
    .eq('job_id', jobId);
  if (error) return err(error.message);
  revalidatePath('/jobs');
  return ok({ removed: true });
}
