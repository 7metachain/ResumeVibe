'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { createClient } from '@/lib/supabase/server';
import { ATTACHMENT_KINDS } from '@/lib/profile-attachments';
import { ok, err, type Result } from '@/lib/utils/result';

const profileSchema = z.object({
  name: z.string().max(100).optional().nullable(),
  headline: z.string().max(200).optional().nullable(),
  phone: z.string().max(40).optional().nullable(),
  links: z
    .array(z.object({ type: z.string().max(40), url: z.string().url() }))
    .max(10)
    .optional(),
});

export type ProfileInput = z.infer<typeof profileSchema>;

export async function updateProfile(input: ProfileInput): Promise<Result<{ updated: true }>> {
  const parsed = profileSchema.safeParse(input);
  if (!parsed.success) return err('输入不合法');

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return err('未登录');

  const { error } = await supabase
    .from('profiles')
    .update({
      name: parsed.data.name ?? null,
      headline: parsed.data.headline ?? null,
      phone: parsed.data.phone ?? null,
      links: parsed.data.links ?? [],
    })
    .eq('user_id', user.id);
  if (error) return err(error.message);

  revalidatePath('/onboarding');
  return ok({ updated: true });
}

// ─── Multimedia attachments ───────────────────────────────────
//
// Stored inside profiles.basics_jsonb.attachments to avoid a schema migration.
// Per Q5 decision: portfolio-level (one bag for the whole user), not per-project.
// Constants / labels: `@/lib/profile-attachments` (client-safe).

const attachmentSchema = z.object({
  kind: z.enum(ATTACHMENT_KINDS as unknown as [string, ...string[]]),
  url: z.string().url(),
  label: z.string().max(80).optional().default(''),
});

const updateAttachmentsSchema = z.object({
  attachments: z.array(attachmentSchema).max(20),
});

export async function updateAttachments(
  input: z.infer<typeof updateAttachmentsSchema>,
): Promise<Result<{ updated: true }>> {
  const parsed = updateAttachmentsSchema.safeParse(input);
  if (!parsed.success) return err(parsed.error.issues[0]?.message ?? '链接格式不合法');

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

  // Merge: keep skills/education, replace attachments.
  const existingBasics =
    existing?.basics_jsonb && typeof existing.basics_jsonb === 'object'
      ? (existing.basics_jsonb as Record<string, unknown>)
      : {};
  const nextBasics = { ...existingBasics, attachments: parsed.data.attachments };

  const { error } = await supabase
    .from('profiles')
    .update({ basics_jsonb: nextBasics })
    .eq('user_id', user.id);
  if (error) return err(error.message);

  revalidatePath('/onboarding/review');
  revalidatePath('/resumes');
  revalidatePath('/');
  revalidatePath('/home');
  return ok({ updated: true });
}
