'use server';

import { revalidatePath } from 'next/cache';
import { createClient } from '@/lib/supabase/server';
import { markApplied } from '@/actions/application';
import { ok, err, type Result } from '@/lib/utils/result';

/** Heuristic: demo Web3 jobs carry tag `Web3` or company name contains Web3. */
function isWeb3MockJob(tags: string[] | null | undefined, company: string): boolean {
  const t = (tags ?? []).map((x) => x.toLowerCase());
  if (t.includes('web3')) return true;
  return company.toLowerCase().includes('web3');
}

export interface Web3ApplyBundle {
  resumeId: string;
  jobId: string;
  jobTitle: string;
  company: string;
  alreadyApplied: boolean;
}

/**
 * Resumes that target a Web3-demo JD and do not yet have an application row.
 */
export async function listWeb3OneClickBundles(): Promise<Web3ApplyBundle[]> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return [];
  const uid = user.id;

  const { data: resumes, error: rErr } = await supabase
    .from('resumes')
    .select('id,job_id,jobs(id,title,company,tags)')
    .eq('user_id', user.id)
    .not('job_id', 'is', null);
  if (rErr || !resumes?.length) return [];

  const bundles: Web3ApplyBundle[] = [];
  const seen = new Set<string>();

  async function pushBundle(resumeId: string, j: { id: string; title: string; company: string; tags: string[] }) {
    const key = `${resumeId}:${j.id}`;
    if (seen.has(key)) return;
    if (!isWeb3MockJob(j.tags, j.company ?? '')) return;

    const { data: existing } = await supabase
      .from('applications')
      .select('id')
      .eq('user_id', uid)
      .eq('resume_id', resumeId)
      .eq('job_id', j.id)
      .maybeSingle();

    seen.add(key);
    bundles.push({
      resumeId,
      jobId: j.id,
      jobTitle: j.title ?? '',
      company: j.company ?? '',
      alreadyApplied: !!existing,
    });
  }

  for (const row of resumes) {
    const j = row.jobs as { id: string; title: string; company: string; tags: string[] } | null;
    if (j?.id) await pushBundle(row.id as string, j);
  }

  const resumeIds = resumes.map((r) => r.id as string);
  const { data: links, error: lErr } = await supabase
    .from('resume_job_links')
    .select('resume_id,job_id,jobs(id,title,company,tags)')
    .in('resume_id', resumeIds);
  if (lErr) return bundles;

  for (const l of links ?? []) {
    const j = l.jobs as { id: string; title: string; company: string; tags: string[] } | null;
    if (j?.id) await pushBundle(l.resume_id as string, j);
  }

  return bundles.filter((b) => !b.alreadyApplied);
}

/**
 * Mock「一键投递」：为当前所有 Web3 演示 bundle 写入已投递记录（跳过已存在的）。
 */
export async function mockBulkApplyWeb3Bundles(): Promise<Result<{ created: number; skipped: number }>> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return err('未登录');

  const pending = await listWeb3OneClickBundles();
  if (pending.length === 0) return err('没有可一键投递的 Web3 演示岗位（需已生成对应简历且未标记投递）');

  let created = 0;
  let skipped = 0;
  for (const b of pending) {
    const r = await markApplied({ resumeId: b.resumeId, jobId: b.jobId, note: '一键投递（演示）' });
    if (r.ok) created++;
    else skipped++;
  }

  revalidatePath('/applications');
  revalidatePath('/');
  revalidatePath('/home');
  return ok({ created, skipped });
}
