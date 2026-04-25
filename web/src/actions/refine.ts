'use server';

/**
 * Onboarding step 1.2 — AI scans materials and proposes follow-up questions.
 * 「我的简历 → 简历素材」Tab 将输出持久化到 `profiles.basics_jsonb.refinements_cache`。
 */

import { revalidatePath } from 'next/cache';
import { createClient } from '@/lib/supabase/server';
import { runPrompt } from '@/lib/llm/run';
import {
  mergeRefinementsCacheIntoBasics,
  parseRefinementsCache,
  stripRefinementsCacheFromBasics,
} from '@/lib/refinements-cache';
import { ok, err, type Result } from '@/lib/utils/result';
import type { SuggestRefinementsInput, SuggestRefinementsOutput } from '@/lib/llm/prompts/suggestRefinements';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/types/database';

async function buildRefinementInput(
  supabase: SupabaseClient<Database>,
  userId: string,
): Promise<Result<SuggestRefinementsInput>> {
  const [{ data: experiences }, { data: projects }] = await Promise.all([
    supabase
      .from('experiences')
      .select('id,title,company,bullets')
      .eq('user_id', userId)
      .order('display_order'),
    supabase
      .from('projects')
      .select('id,title,summary,role,tech')
      .eq('user_id', userId)
      .order('display_order'),
  ]);

  if ((experiences?.length ?? 0) === 0 && (projects?.length ?? 0) === 0) {
    return err('请先添加至少 1 段经历或项目');
  }

  return ok({
    experiences: (experiences ?? []).map((e) => ({
      id: e.id,
      title: e.title,
      company: e.company,
      bullets: Array.isArray(e.bullets) ? (e.bullets as string[]) : [],
    })),
    projects: (projects ?? []).map((p) => ({
      id: p.id,
      title: p.title,
      summary: p.summary ?? '',
      role: p.role ?? '',
      tech: p.tech ?? [],
    })),
  });
}

export async function getRefinements(): Promise<Result<SuggestRefinementsOutput>> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return err('未登录');

  const input = await buildRefinementInput(supabase, user.id);
  if (!input.ok) return input;
  return runPrompt('suggestRefinements', input.data) as Promise<Result<SuggestRefinementsOutput>>;
}

/** Run LLM + write `basics_jsonb.refinements_cache` (invalidated when material changes). */
export async function refreshRefinementsCacheAndPersist(): Promise<Result<SuggestRefinementsOutput>> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return err('未登录');

  const input = await buildRefinementInput(supabase, user.id);
  if (!input.ok) return input;

  const llm = await runPrompt('suggestRefinements', input.data);
  if (!llm.ok) return llm;

  const { data: existing } = await supabase
    .from('profiles')
    .select('basics_jsonb')
    .eq('user_id', user.id)
    .maybeSingle();

  const merged = mergeRefinementsCacheIntoBasics(existing?.basics_jsonb, llm.data);
  const { error } = await supabase.from('profiles').update({ basics_jsonb: merged }).eq('user_id', user.id);
  if (error) return err(error.message);

  revalidatePath('/resumes');
  revalidatePath('/');
  revalidatePath('/home');
  revalidatePath('/onboarding/review');
  return llm;
}

/** Call after experience/project edits so cached suggestions are not stale. */
export async function clearRefinementsCache(): Promise<Result<{ cleared: boolean }>> {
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

  if (!parseRefinementsCache(existing?.basics_jsonb)) {
    return ok({ cleared: false });
  }

  const stripped = stripRefinementsCacheFromBasics(existing?.basics_jsonb);
  const { error } = await supabase.from('profiles').update({ basics_jsonb: stripped }).eq('user_id', user.id);
  if (error) return err(error.message);

  revalidatePath('/resumes');
  revalidatePath('/');
  revalidatePath('/home');
  return ok({ cleared: true });
}
