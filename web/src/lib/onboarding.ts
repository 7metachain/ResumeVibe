/**
 * Onboarding state helpers.
 *
 * Per Q4 decision: gating is STRICT — until all 3 steps are complete the user
 * is redirected back into /onboarding from any other app route.
 *
 * "Complete" means:
 *   step 1 — at least one experience OR project exists
 *   step 2 — implicit; we don't require the user to actually answer AI
 *            suggestions, only to have visited the refine page conceptually.
 *            For now: same condition as step 1 (just having material).
 *   step 3 — intents row exists with non-empty target_roles
 *   step 4 — PRD 0.3：`intents.recommendations_onboarding_completed_at` 已写入（推荐页点完成/跳过）
 *
 * Design tradeoff: forcing the user to "answer N suggestions" would be too
 * coercive for a refine step that's really an *opportunity*. So step 2 is
 * essentially auto-passed; the page itself motivates engagement.
 */

import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/types/database';

export type OnboardingStep = 'material' | 'refine' | 'intent' | 'recommendations';

export interface OnboardingState {
  hasMaterial: boolean;
  hasIntent: boolean;
  /** PRD 0.3：看过推荐步（含跳过）后为 true */
  hasRecommendationsOnboarding: boolean;
  complete: boolean;
  /** The next step the user should land on. */
  nextStep: OnboardingStep | null;
  /** URL the user should be redirected to. */
  nextHref: string;
}

export async function getOnboardingState(
  supabase: SupabaseClient<Database>,
  userId: string,
): Promise<OnboardingState> {
  const [{ count: expCount }, { count: projCount }, { data: intent }] = await Promise.all([
    supabase
      .from('experiences')
      .select('id', { count: 'exact', head: true })
      .eq('user_id', userId),
    supabase
      .from('projects')
      .select('id', { count: 'exact', head: true })
      .eq('user_id', userId),
    supabase
      .from('intents')
      .select('target_roles, recommendations_onboarding_completed_at')
      .eq('user_id', userId)
      .maybeSingle(),
  ]);

  const hasMaterial = (expCount ?? 0) > 0 || (projCount ?? 0) > 0;
  const hasIntent = !!intent && (intent.target_roles?.length ?? 0) > 0;
  const hasRecommendationsOnboarding = !!intent?.recommendations_onboarding_completed_at;
  const complete = hasMaterial && hasIntent && hasRecommendationsOnboarding;

  let nextStep: OnboardingStep | null = null;
  let nextHref = '/onboarding';
  if (!hasMaterial) {
    nextStep = 'material';
    nextHref = '/onboarding/upload';
  } else if (!hasIntent) {
    nextStep = 'intent';
    nextHref = '/onboarding/intent';
  } else if (!hasRecommendationsOnboarding) {
    nextStep = 'recommendations';
    nextHref = '/onboarding/recommendations';
  }

  return {
    hasMaterial,
    hasIntent,
    hasRecommendationsOnboarding,
    complete,
    nextStep,
    nextHref,
  };
}

/**
 * Routes that are always reachable, regardless of onboarding state.
 * Anything starting with /onboarding is implicitly always reachable.
 */
/** 引导未完成时仍可访问：PRD 0.4 岗位市场 */
export const ONBOARDING_BYPASS_PREFIXES = ['/onboarding', '/jobs'];

/** Normalize `x-current-path` / `next-url` fallbacks (may be absolute URL). */
export function normalizeAppPathname(raw: string | null): string {
  if (!raw) return '/';
  const t = raw.trim();
  if (t.startsWith('http://') || t.startsWith('https://')) {
    try {
      return new URL(t).pathname || '/';
    } catch {
      return '/';
    }
  }
  const path = (t.split('?')[0] || '/').split('#')[0] || '/';
  return path.startsWith('/') ? path : `/${path}`;
}

export function isOnboardingBypassed(pathname: string): boolean {
  const path = normalizeAppPathname(pathname);
  return ONBOARDING_BYPASS_PREFIXES.some((p) => path.startsWith(p));
}
