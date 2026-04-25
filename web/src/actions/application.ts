'use server';

/**
 * Application status tracking — the "PM dashboard" for the user's job hunt.
 *
 * Status machine (see docs/data-model.md):
 *   draft → applied → viewed → chatting → interview_1 → interview_2
 *         → interview_final → offer
 *                          ↘ rejected / ghosted (terminal)
 *
 * History: every status change is appended to status_history (jsonb array)
 * with timestamp + optional note. We never mutate past entries — pure log.
 */

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { createClient } from '@/lib/supabase/server';
import { runPrompt } from '@/lib/llm/run';
import { ok, err, type Result } from '@/lib/utils/result';
import type {
  ApplicationStatus,
  StatusHistoryEntry,
  JdParsed,
  ResumeContent,
} from '@/types/database';
import type { ApplicationListItem, ApplicationDetail } from './application-types';

const idSchema = z.string().uuid();

const markAppliedSchema = z.object({
  resumeId: z.string().uuid(),
  jobId: z.string().uuid().optional(),
  note: z.string().max(500).optional(),
});

export async function markApplied(
  input: z.infer<typeof markAppliedSchema>,
): Promise<Result<{ applicationId: string }>> {
  const parsed = markAppliedSchema.safeParse(input);
  if (!parsed.success) return err('输入不合法');

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return err('未登录');

  // Idempotent: if there's already an application for (resume, job), update it.
  const existing = await supabase
    .from('applications')
    .select('id,status,status_history')
    .eq('user_id', user.id)
    .eq('resume_id', parsed.data.resumeId)
    .eq('job_id', parsed.data.jobId ?? '')
    .maybeSingle();

  const now = new Date().toISOString();
  const newEntry: StatusHistoryEntry = { status: 'applied', at: now, note: parsed.data.note };

  if (existing.data) {
    const history = (existing.data.status_history ?? []) as StatusHistoryEntry[];
    const { error } = await supabase
      .from('applications')
      .update({
        status: 'applied',
        applied_at: now,
        status_history: [...history, newEntry],
      })
      .eq('id', existing.data.id);
    if (error) return err(error.message);
    revalidatePath('/applications');
    revalidatePath('/');
    revalidatePath('/home');
    return ok({ applicationId: existing.data.id });
  }

  const { data, error } = await supabase
    .from('applications')
    .insert({
      user_id: user.id,
      resume_id: parsed.data.resumeId,
      job_id: parsed.data.jobId ?? null,
      status: 'applied',
      applied_at: now,
      status_history: [newEntry],
      notes: parsed.data.note ?? null,
    })
    .select('id')
    .single();
  if (error) return err(error.message);

  revalidatePath('/applications');
  revalidatePath('/');
  revalidatePath('/home');
  return ok({ applicationId: data.id });
}

const updateStatusSchema = z.object({
  applicationId: z.string().uuid(),
  status: z.enum([
    'draft',
    'applied',
    'viewed',
    'chatting',
    'interview_1',
    'interview_2',
    'interview_final',
    'offer',
    'rejected',
    'ghosted',
  ]),
  note: z.string().max(500).optional(),
});

export async function updateApplicationStatus(
  input: z.infer<typeof updateStatusSchema>,
): Promise<Result<{ updated: true }>> {
  const parsed = updateStatusSchema.safeParse(input);
  if (!parsed.success) return err('输入不合法');

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return err('未登录');

  const { data: row, error: getErr } = await supabase
    .from('applications')
    .select('status,status_history')
    .eq('id', parsed.data.applicationId)
    .eq('user_id', user.id)
    .maybeSingle();
  if (getErr || !row) return err(getErr?.message ?? '投递不存在');

  const history = (row.status_history ?? []) as StatusHistoryEntry[];
  const newEntry: StatusHistoryEntry = {
    status: parsed.data.status,
    at: new Date().toISOString(),
    note: parsed.data.note,
  };

  const { error } = await supabase
    .from('applications')
    .update({
      status: parsed.data.status,
      status_history: [...history, newEntry],
    })
    .eq('id', parsed.data.applicationId)
    .eq('user_id', user.id);
  if (error) return err(error.message);

  revalidatePath('/applications');
  revalidatePath('/');
  revalidatePath('/home');
  revalidatePath(`/applications/${parsed.data.applicationId}`);
  return ok({ updated: true });
}

const noteSchema = z.object({
  applicationId: z.string().uuid(),
  notes: z.string().max(5000),
});

export async function updateApplicationNotes(
  input: z.infer<typeof noteSchema>,
): Promise<Result<{ updated: true }>> {
  const parsed = noteSchema.safeParse(input);
  if (!parsed.success) return err('输入不合法');

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return err('未登录');

  const { error } = await supabase
    .from('applications')
    .update({ notes: parsed.data.notes })
    .eq('id', parsed.data.applicationId)
    .eq('user_id', user.id);
  if (error) return err(error.message);

  revalidatePath(`/applications/${parsed.data.applicationId}`);
  revalidatePath('/');
  revalidatePath('/home');
  return ok({ updated: true });
}

export async function deleteApplication(id: string): Promise<Result<{ deleted: true }>> {
  if (!idSchema.safeParse(id).success) return err('id 不合法');
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return err('未登录');

  const { error } = await supabase
    .from('applications')
    .delete()
    .eq('id', id)
    .eq('user_id', user.id);
  if (error) return err(error.message);
  revalidatePath('/applications');
  revalidatePath('/');
  revalidatePath('/home');
  return ok({ deleted: true });
}

/**
 * Generate 3 candidate opening messages for BOSS chat.
 * Used on the apply page; not persisted.
 */
export async function generateGreetings(
  resumeId: string,
): Promise<Result<{ candidates: string[] }>> {
  if (!idSchema.safeParse(resumeId).success) return err('id 不合法');
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return err('未登录');

  const { data: resume } = await supabase
    .from('resumes')
    .select('content_jsonb,jd_snapshot_jsonb')
    .eq('id', resumeId)
    .eq('user_id', user.id)
    .maybeSingle();
  if (!resume) return err('简历不存在');

  const content = resume.content_jsonb as ResumeContent;
  const jd = resume.jd_snapshot_jsonb as JdParsed | null;
  if (!jd) return err('该简历没有关联 JD，无法生成招呼语');

  // Top 3 bullets ranked by length as a crude proxy for richness.
  const allBullets = (content.sections ?? [])
    .flatMap((s) => s.bullets ?? [])
    .map((b) => ({ raw_text: b.text, metric: null }))
    .sort((a, b) => b.raw_text.length - a.raw_text.length)
    .slice(0, 3);

  const r = await runPrompt('generateGreeting', {
    user_headline: content.headline,
    jd_parsed: jd,
    top_evidence: allBullets,
  });
  if (!r.ok) return err(r.error);
  return ok(r.data as { candidates: string[] });
}

// ─── Read helpers (used by pages) ─────────────────────────────

export async function listApplications(): Promise<ApplicationListItem[]> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return [];

  const { data } = await supabase
    .from('applications')
    .select(
      'id,status,applied_at,updated_at,resume_id,job_id,jobs(title,company,tags),resumes(content_jsonb)',
    )
    .eq('user_id', user.id)
    .order('updated_at', { ascending: false })
    .limit(200);

  return (data ?? []).map((row) => {
    const job = row.jobs as { title: string; company: string; tags: string[] | null } | null;
    const resume = row.resumes as { content_jsonb: ResumeContent | null } | null;
    return {
      id: row.id,
      status: row.status as ApplicationStatus,
      applied_at: row.applied_at,
      updated_at: row.updated_at,
      resume_id: row.resume_id,
      job_id: row.job_id,
      job_title: job?.title ?? null,
      job_company: job?.company ?? null,
      job_tags: job?.tags ?? null,
      resume_headline: resume?.content_jsonb?.headline ?? null,
    };
  });
}


export async function getApplication(id: string): Promise<Result<ApplicationDetail>> {
  if (!idSchema.safeParse(id).success) return err('id 不合法');
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return err('未登录');

  const { data, error } = await supabase
    .from('applications')
    .select(
      'id,status,applied_at,created_at,updated_at,status_history,notes,resume_id,job_id,jobs(id,title,company,source_url),resumes(id,content_jsonb)',
    )
    .eq('id', id)
    .eq('user_id', user.id)
    .maybeSingle();
  if (error) return err(error.message);
  if (!data) return err('投递不存在');

  const job = data.jobs as
    | { id: string; title: string; company: string; source_url: string }
    | null;
  const resume = data.resumes as { id: string; content_jsonb: ResumeContent | null } | null;
  return ok({
    id: data.id,
    status: data.status as ApplicationStatus,
    applied_at: data.applied_at,
    created_at: data.created_at,
    updated_at: data.updated_at,
    status_history: (data.status_history ?? []) as StatusHistoryEntry[],
    notes: data.notes ?? '',
    resume_id: data.resume_id,
    job_id: data.job_id,
    job,
    resume_headline: resume?.content_jsonb?.headline ?? null,
  });
}

