'use server';

/**
 * Portfolio = a public, shareable web view of a resume + selected projects.
 *
 * Slug strategy: 8-char base36, prefixed with the user's first 3 of email
 * for memorability ("alex-x9k2pq3a"). Collisions are rare; on collision we
 * append a random suffix and retry.
 */

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { createClient } from '@/lib/supabase/server';
import { ok, err, type Result } from '@/lib/utils/result';

const inputSchema = z.object({
  resumeId: z.string().uuid(),
  selectedProjectIds: z.array(z.string().uuid()).max(20).default([]),
  theme: z.enum(['minimal', 'cards']).default('minimal'),
  headline: z.string().max(120).optional(),
});

export type PublishInput = z.infer<typeof inputSchema>;

export async function publishPortfolio(
  input: PublishInput,
): Promise<Result<{ slug: string }>> {
  const parsed = inputSchema.safeParse(input);
  if (!parsed.success) return err('输入不合法');

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return err('未登录');

  // Verify the resume belongs to the user (RLS would also catch this; we
  // double-check so we can return a friendly error instead of "no rows").
  const { data: resume } = await supabase
    .from('resumes')
    .select('id')
    .eq('id', parsed.data.resumeId)
    .eq('user_id', user.id)
    .maybeSingle();
  if (!resume) return err('简历不存在');

  // Re-use existing portfolio for this resume if any (idempotent publish).
  const { data: existing } = await supabase
    .from('portfolios')
    .select('id,slug')
    .eq('resume_id', parsed.data.resumeId)
    .maybeSingle();

  if (existing) {
    const { error } = await supabase
      .from('portfolios')
      .update({
        theme: parsed.data.theme,
        headline: parsed.data.headline ?? null,
        selected_project_ids: parsed.data.selectedProjectIds,
      })
      .eq('id', existing.id);
    if (error) return err(error.message);
    revalidatePath(`/p/${existing.slug}`);
    return ok({ slug: existing.slug });
  }

  // First-time publish: generate slug.
  const emailPrefix = (user.email ?? 'u').split('@')[0]?.slice(0, 6).toLowerCase() ?? 'u';
  let lastErr: string | null = null;
  for (let attempt = 0; attempt < 5; attempt++) {
    const slug = `${emailPrefix}-${randomSlug(8 + attempt)}`;
    const { error } = await supabase.from('portfolios').insert({
      user_id: user.id,
      resume_id: parsed.data.resumeId,
      slug,
      theme: parsed.data.theme,
      headline: parsed.data.headline ?? null,
      selected_project_ids: parsed.data.selectedProjectIds,
    });
    if (!error) {
      revalidatePath(`/p/${slug}`);
      return ok({ slug });
    }
    if (error.code !== '23505') return err(error.message); // not a unique violation → real error
    lastErr = error.message;
  }
  return err(lastErr ?? '无法生成唯一短链，请重试');
}

export async function getPortfolioBySlug(slug: string) {
  const supabase = await createClient();
  // Public read policy on portfolios allows this without auth.
  const { data: portfolio } = await supabase
    .from('portfolios')
    .select('*')
    .eq('slug', slug)
    .maybeSingle();
  if (!portfolio) return null;

  const [{ data: resume }, { data: profile }, projectsResp] = await Promise.all([
    supabase
      .from('resumes')
      .select('content_jsonb,job_id,created_at,jobs(title,company)')
      .eq('id', portfolio.resume_id ?? '')
      .maybeSingle(),
    supabase
      .from('profiles')
      .select('name,headline,links,basics_jsonb')
      .eq('user_id', portfolio.user_id)
      .maybeSingle(),
    portfolio.selected_project_ids?.length
      ? supabase
          .from('projects')
          .select('id,title,summary,role,tech,links,media')
          .in('id', portfolio.selected_project_ids)
      : Promise.resolve({ data: [] as unknown[] }),
  ]);

  // Fire-and-forget view counter (RPC bypasses RLS via security definer).
  supabase.rpc('increment_portfolio_view', { p_slug: slug }).then(
    () => undefined,
    () => undefined,
  );

  return { portfolio, resume, profile, projects: (projectsResp.data ?? []) as PublicProject[] };
}

export interface PublicProject {
  id: string;
  title: string;
  summary: string | null;
  role: string | null;
  tech: string[];
  links: { type: string; url: string }[];
  media: unknown[];
}

function randomSlug(len: number): string {
  const chars = 'abcdefghjkmnpqrstuvwxyz23456789'; // no 0/o/1/i/l ambiguity
  let s = '';
  for (let i = 0; i < len; i++) {
    s += chars[Math.floor(Math.random() * chars.length)];
  }
  return s;
}
