'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { createClient } from '@/lib/supabase/server';
import { clearRefinementsCache } from '@/actions/refine';
import { ok, err, type Result } from '@/lib/utils/result';

const projectSchema = z.object({
  id: z.string().uuid().optional(),
  title: z.string().min(1).max(120),
  summary: z.string().max(500).nullable().optional(),
  role: z.string().max(80).nullable().optional(),
  tech: z.array(z.string().max(40)).max(30).default([]),
  links: z
    .array(z.object({ type: z.string().max(40), url: z.string().url() }))
    .max(10)
    .default([]),
});

export type ProjectInput = z.infer<typeof projectSchema>;

export async function upsertProject(input: ProjectInput): Promise<Result<{ id: string }>> {
  const parsed = projectSchema.safeParse(input);
  if (!parsed.success) return err(parsed.error.issues[0]?.message ?? '输入不合法');

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return err('未登录');

  const row = {
    user_id: user.id,
    title: parsed.data.title,
    summary: parsed.data.summary ?? null,
    role: parsed.data.role ?? null,
    tech: parsed.data.tech,
    links: parsed.data.links,
  };

  if (parsed.data.id) {
    const { error } = await supabase
      .from('projects')
      .update(row)
      .eq('id', parsed.data.id)
      .eq('user_id', user.id);
    if (error) return err(error.message);
    revalidatePath('/onboarding/review');
    await clearRefinementsCache();
    return ok({ id: parsed.data.id });
  }

  const { data, error } = await supabase
    .from('projects')
    .insert({ ...row, media: [], tags: [] })
    .select('id')
    .single();
  if (error) return err(error.message);
  revalidatePath('/onboarding/review');
  await clearRefinementsCache();
  return ok({ id: data.id });
}

export async function deleteProject(id: string): Promise<Result<{ deleted: true }>> {
  if (!z.string().uuid().safeParse(id).success) return err('id 不合法');
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return err('未登录');

  const { error } = await supabase.from('projects').delete().eq('id', id).eq('user_id', user.id);
  if (error) return err(error.message);

  revalidatePath('/onboarding/review');
  await clearRefinementsCache();
  return ok({ deleted: true });
}
