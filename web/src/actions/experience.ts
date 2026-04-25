'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { createClient } from '@/lib/supabase/server';
import { clearRefinementsCache } from '@/actions/refine';
import { ok, err, type Result } from '@/lib/utils/result';

const experienceSchema = z.object({
  id: z.string().uuid().optional(),
  title: z.string().min(1).max(120),
  company: z.string().min(1).max(120),
  start_date: z.string().nullable().optional(),
  end_date: z.string().nullable().optional(),
  bullets: z.array(z.string().max(500)).max(20).default([]),
});

export type ExperienceInput = z.infer<typeof experienceSchema>;

export async function upsertExperience(input: ExperienceInput): Promise<Result<{ id: string }>> {
  const parsed = experienceSchema.safeParse(input);
  if (!parsed.success) return err(parsed.error.issues[0]?.message ?? '输入不合法');

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return err('未登录');

  const row = {
    user_id: user.id,
    title: parsed.data.title,
    company: parsed.data.company,
    start_date: normalizeDate(parsed.data.start_date),
    end_date: normalizeDate(parsed.data.end_date),
    bullets: parsed.data.bullets,
  };

  if (parsed.data.id) {
    const { error } = await supabase
      .from('experiences')
      .update(row)
      .eq('id', parsed.data.id)
      .eq('user_id', user.id);
    if (error) return err(error.message);
    revalidatePath('/onboarding/review');
    await clearRefinementsCache();
    return ok({ id: parsed.data.id });
  }

  const { data, error } = await supabase
    .from('experiences')
    .insert({ ...row, tags: [] })
    .select('id')
    .single();
  if (error) return err(error.message);
  revalidatePath('/onboarding/review');
  await clearRefinementsCache();
  return ok({ id: data.id });
}

export async function deleteExperience(id: string): Promise<Result<{ deleted: true }>> {
  if (!z.string().uuid().safeParse(id).success) return err('id 不合法');
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return err('未登录');

  const { error } = await supabase
    .from('experiences')
    .delete()
    .eq('id', id)
    .eq('user_id', user.id);
  if (error) return err(error.message);

  revalidatePath('/onboarding/review');
  await clearRefinementsCache();
  return ok({ deleted: true });
}

function normalizeDate(s: string | null | undefined): string | null {
  if (!s || !s.trim()) return null;
  const v = s.trim();
  if (/^\d{4}-\d{2}$/.test(v)) return `${v}-01`;
  if (/^\d{4}-\d{2}-\d{2}$/.test(v)) return v;
  return null;
}
