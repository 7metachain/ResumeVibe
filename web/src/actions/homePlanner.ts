'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { createClient } from '@/lib/supabase/server';
import { ok, err, type Result } from '@/lib/utils/result';

const dateStr = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, '日期格式须为 YYYY-MM-DD');

const listRangeSchema = z.object({
  from: dateStr,
  to: dateStr,
});

export type HomePlannerEntryRow = {
  id: string;
  entry_date: string;
  kind: 'todo' | 'company_status';
  title: string;
  body: string | null;
  display_company: string | null;
  created_at: string;
};

/** 投递追踪里出现过的公司名（去重），供日历「公司备忘」搜索选择。 */
export async function listAppliedCompanyNames(): Promise<Result<string[]>> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return err('未登录');

  const { data, error } = await supabase
    .from('applications')
    .select('jobs(company)')
    .eq('user_id', user.id)
    .limit(500);
  if (error) return err(error.message);

  const set = new Set<string>();
  for (const row of data ?? []) {
    const j = row.jobs as { company: string | null } | null;
    const c = (j?.company ?? '').trim();
    if (c) set.add(c);
  }
  const list = [...set].sort((a, b) => a.localeCompare(b, 'zh-CN'));
  return ok(list);
}

export async function listHomePlannerEntriesInRange(
  input: z.infer<typeof listRangeSchema>,
): Promise<Result<HomePlannerEntryRow[]>> {
  const parsed = listRangeSchema.safeParse(input);
  if (!parsed.success) return err(parsed.error.issues[0]?.message ?? '参数不合法');

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return err('未登录');

  const { data, error } = await supabase
    .from('home_planner_entries')
    .select('id,entry_date,kind,title,body,display_company,created_at')
    .eq('user_id', user.id)
    .gte('entry_date', parsed.data.from)
    .lte('entry_date', parsed.data.to)
    .order('entry_date', { ascending: true })
    .order('created_at', { ascending: true });

  if (error) {
    if (error.message.includes('home_planner_entries') || error.message.includes('schema cache')) {
      return ok([]);
    }
    return err(error.message);
  }

  return ok((data ?? []) as HomePlannerEntryRow[]);
}

const createSchema = z.object({
  entry_date: dateStr,
  kind: z.enum(['todo', 'company_status']),
  title: z.string().min(1).max(200),
  body: z.string().max(2000).optional().nullable(),
  display_company: z.string().max(120).optional().nullable(),
});

export async function createHomePlannerEntry(
  input: z.infer<typeof createSchema>,
): Promise<Result<{ id: string }>> {
  const parsed = createSchema.safeParse(input);
  if (!parsed.success) return err(parsed.error.issues[0]?.message ?? '输入不合法');

  if (parsed.data.kind === 'company_status' && !parsed.data.display_company?.trim()) {
    return err('公司相关备忘请填写公司名称');
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return err('未登录');

  const { data, error } = await supabase
    .from('home_planner_entries')
    .insert({
      user_id: user.id,
      entry_date: parsed.data.entry_date,
      kind: parsed.data.kind,
      title: parsed.data.title.trim(),
      body: parsed.data.body?.trim() || null,
      display_company:
        parsed.data.kind === 'company_status' ? parsed.data.display_company?.trim() || null : null,
    })
    .select('id')
    .single();

  if (error) return err(error.message);
  revalidatePath('/home');
  return ok({ id: data.id });
}

const deleteSchema = z.object({ id: z.string().uuid() });

export async function deleteHomePlannerEntry(input: z.infer<typeof deleteSchema>): Promise<Result<{ ok: true }>> {
  const parsed = deleteSchema.safeParse(input);
  if (!parsed.success) return err('输入不合法');

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return err('未登录');

  const { error } = await supabase
    .from('home_planner_entries')
    .delete()
    .eq('id', parsed.data.id)
    .eq('user_id', user.id);

  if (error) return err(error.message);
  revalidatePath('/home');
  return ok({ ok: true });
}
