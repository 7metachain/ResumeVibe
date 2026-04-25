'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { createClient } from '@/lib/supabase/server';
import { ok, err, type Result } from '@/lib/utils/result';

const huntKinds = z.enum(['note', 'applied', 'screen', 'interview', 'offer', 'reject', 'other']);

export type HuntEventKind = z.infer<typeof huntKinds>;

export interface HuntTimelineWithEvents {
  id: string;
  display_company: string;
  company_key: string;
  notes: string | null;
  updated_at: string;
  events: {
    id: string;
    occurred_at: string;
    kind: HuntEventKind;
    title: string;
    body: string | null;
  }[];
}

function companyKeyFromDisplay(name: string): string {
  return name.trim().toLowerCase() || '__unknown__';
}

export async function listHuntTimelines(): Promise<HuntTimelineWithEvents[]> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return [];

  const { data: timelines, error: tErr } = await supabase
    .from('company_hunt_timelines')
    .select('id,display_company,company_key,notes,updated_at')
    .eq('user_id', user.id)
    .order('updated_at', { ascending: false });
  if (tErr) {
    const m = tErr.message ?? '';
    if (m.includes('company_hunt') || m.includes('schema cache') || m.includes('does not exist')) return [];
    return [];
  }
  if (!timelines?.length) return [];

  const ids = timelines.map((t) => t.id);
  const { data: events, error: eErr } = await supabase
    .from('company_hunt_events')
    .select('id,timeline_id,occurred_at,kind,title,body')
    .in('timeline_id', ids)
    .order('occurred_at', { ascending: false });
  if (eErr) {
    return timelines.map((t) => ({
      id: t.id,
      display_company: t.display_company,
      company_key: t.company_key,
      notes: t.notes,
      updated_at: t.updated_at,
      events: [],
    }));
  }

  const byTl = new Map<string, HuntTimelineWithEvents['events']>();
  for (const e of events ?? []) {
    const arr = byTl.get(e.timeline_id) ?? [];
    arr.push({
      id: e.id,
      occurred_at: e.occurred_at,
      kind: e.kind as HuntEventKind,
      title: e.title,
      body: e.body,
    });
    byTl.set(e.timeline_id, arr);
  }

  return timelines.map((t) => ({
    id: t.id,
    display_company: t.display_company,
    company_key: t.company_key,
    notes: t.notes,
    updated_at: t.updated_at,
    events: byTl.get(t.id) ?? [],
  }));
}

const createTimelineSchema = z.object({
  displayCompany: z.string().min(1).max(120),
  notes: z.string().max(2000).optional(),
});

export async function createHuntTimeline(
  input: z.infer<typeof createTimelineSchema>,
): Promise<Result<{ id: string }>> {
  const parsed = createTimelineSchema.safeParse(input);
  if (!parsed.success) return err(parsed.error.issues[0]?.message ?? '输入不合法');

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return err('未登录');

  const key = companyKeyFromDisplay(parsed.data.displayCompany);
  const { data, error } = await supabase
    .from('company_hunt_timelines')
    .insert({
      user_id: user.id,
      display_company: parsed.data.displayCompany.trim(),
      company_key: key,
      notes: parsed.data.notes?.trim() || null,
    })
    .select('id')
    .single();
  if (error) {
    if (error.code === '23505') return err('该公司的时间线已存在，请在下方直接添加事件。');
    return err(error.message);
  }

  revalidatePath('/home');
  revalidatePath('/');
  return ok({ id: data.id });
}

const addEventSchema = z.object({
  timelineId: z.string().uuid(),
  kind: huntKinds,
  title: z.string().min(1).max(200),
  body: z.string().max(5000).optional(),
  occurredAt: z.string().optional(),
});

export async function addHuntEvent(input: z.infer<typeof addEventSchema>): Promise<Result<{ id: string }>> {
  const parsed = addEventSchema.safeParse(input);
  if (!parsed.success) return err(parsed.error.issues[0]?.message ?? '输入不合法');

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return err('未登录');

  const { data: tl } = await supabase
    .from('company_hunt_timelines')
    .select('id')
    .eq('id', parsed.data.timelineId)
    .eq('user_id', user.id)
    .maybeSingle();
  if (!tl) return err('时间线不存在');

  const { data, error } = await supabase
    .from('company_hunt_events')
    .insert({
      timeline_id: parsed.data.timelineId,
      kind: parsed.data.kind,
      title: parsed.data.title.trim(),
      body: parsed.data.body?.trim() || null,
      occurred_at: parsed.data.occurredAt ?? new Date().toISOString(),
    })
    .select('id')
    .single();
  if (error) return err(error.message);

  await supabase
    .from('company_hunt_timelines')
    .update({ updated_at: new Date().toISOString() })
    .eq('id', parsed.data.timelineId);

  revalidatePath('/home');
  revalidatePath('/');
  return ok({ id: data.id });
}

export async function deleteHuntEvent(eventId: string): Promise<Result<{ deleted: true }>> {
  if (!z.string().uuid().safeParse(eventId).success) return err('id 不合法');
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return err('未登录');

  const { data: ev } = await supabase
    .from('company_hunt_events')
    .select('id,timeline_id')
    .eq('id', eventId)
    .maybeSingle();
  if (!ev) return err('记录不存在');

  const { data: tl } = await supabase
    .from('company_hunt_timelines')
    .select('user_id')
    .eq('id', ev.timeline_id)
    .maybeSingle();
  if (!tl || tl.user_id !== user.id) return err('无权删除');

  const { error } = await supabase.from('company_hunt_events').delete().eq('id', eventId);
  if (error) return err(error.message);

  revalidatePath('/home');
  revalidatePath('/');
  return ok({ deleted: true });
}
