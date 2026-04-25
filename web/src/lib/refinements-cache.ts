import type { RefinementSuggestion, SuggestRefinementsOutput } from '@/lib/llm/prompts/suggestRefinements';

export const REFINEMENTS_CACHE_KEY = 'refinements_cache' as const;

/** Stored under `profiles.basics_jsonb.refinements_cache` */
export type RefinementsCachePayload = SuggestRefinementsOutput & {
  /** ISO timestamp when this snapshot was written */
  cached_at: string;
};

export function parseRefinementsCache(basics: unknown): RefinementsCachePayload | null {
  if (!basics || typeof basics !== 'object') return null;
  const raw = (basics as Record<string, unknown>)[REFINEMENTS_CACHE_KEY];
  if (!raw || typeof raw !== 'object') return null;
  const o = raw as Record<string, unknown>;
  if (!Array.isArray(o.suggestions) || typeof o.overall_note !== 'string') return null;
  const suggestions = o.suggestions.filter(isSuggestion);
  if (typeof o.cached_at !== 'string') return null;
  return {
    suggestions,
    overall_note: o.overall_note,
    cached_at: o.cached_at,
  };
}

function isSuggestion(x: unknown): x is RefinementSuggestion {
  if (!x || typeof x !== 'object') return false;
  const s = x as Record<string, unknown>;
  return (
    typeof s.target === 'string' &&
    typeof s.target_label === 'string' &&
    typeof s.kind === 'string' &&
    typeof s.question === 'string'
  );
}

export function mergeRefinementsCacheIntoBasics(
  basics: unknown,
  payload: SuggestRefinementsOutput,
): Record<string, unknown> {
  const base =
    basics && typeof basics === 'object' && !Array.isArray(basics)
      ? { ...(basics as Record<string, unknown>) }
      : {};
  const next: RefinementsCachePayload = {
    ...payload,
    cached_at: new Date().toISOString(),
  };
  base[REFINEMENTS_CACHE_KEY] = next;
  return base;
}

export function stripRefinementsCacheFromBasics(basics: unknown): Record<string, unknown> {
  const base =
    basics && typeof basics === 'object' && !Array.isArray(basics)
      ? { ...(basics as Record<string, unknown>) }
      : {};
  delete base[REFINEMENTS_CACHE_KEY];
  return base;
}
