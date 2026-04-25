import type {
  RecommendJobsLegacyItem,
  RecommendJobsOutput,
  RecommendJobsItem,
  CachedJobRecommendation,
} from '@/lib/llm/prompts/recommendJobs';

export const JOB_RECS_CACHE_KEY = 'job_direction_recs_cache' as const;

export type JobRecsCachePayload = {
  recommendations: CachedJobRecommendation[];
  cached_at: string;
};

function isV2Item(x: unknown): x is RecommendJobsItem {
  return (
    !!x &&
    typeof x === 'object' &&
    typeof (x as { job_id?: string }).job_id === 'string' &&
    typeof (x as { job_title?: string }).job_title === 'string' &&
    typeof (x as { job_company?: string }).job_company === 'string' &&
    typeof (x as { type?: string }).type === 'string' &&
    typeof (x as { match_score?: number }).match_score === 'number' &&
    typeof (x as { why?: string }).why === 'string' &&
    Array.isArray((x as { suggested_keywords?: string[] }).suggested_keywords)
  );
}

function isLegacyItem(x: unknown): x is RecommendJobsLegacyItem {
  return (
    !!x &&
    typeof x === 'object' &&
    typeof (x as { role?: string }).role === 'string' &&
    typeof (x as { type?: string }).type === 'string' &&
    typeof (x as { match_score?: number }).match_score === 'number' &&
    typeof (x as { why?: string }).why === 'string' &&
    Array.isArray((x as { suggested_keywords?: string[] }).suggested_keywords) &&
    typeof (x as { job_id?: string }).job_id !== 'string'
  );
}

export function parseJobRecsCache(basics: unknown): JobRecsCachePayload | null {
  if (!basics || typeof basics !== 'object') return null;
  const raw = (basics as Record<string, unknown>)[JOB_RECS_CACHE_KEY];
  if (!raw || typeof raw !== 'object') return null;
  const o = raw as Record<string, unknown>;
  if (!Array.isArray(o.recommendations) || typeof o.cached_at !== 'string') return null;
  const recommendations: CachedJobRecommendation[] = [];
  for (const x of o.recommendations) {
    if (isV2Item(x)) recommendations.push(x);
    else if (isLegacyItem(x)) recommendations.push(x);
  }
  if (recommendations.length === 0) return null;
  return {
    recommendations,
    cached_at: o.cached_at,
  };
}

export function mergeJobRecsIntoBasics(
  basics: unknown,
  data: RecommendJobsOutput,
): Record<string, unknown> {
  const base =
    basics && typeof basics === 'object' && !Array.isArray(basics)
      ? { ...(basics as Record<string, unknown>) }
      : {};
  const payload: JobRecsCachePayload = {
    recommendations: data.recommendations,
    cached_at: new Date().toISOString(),
  };
  base[JOB_RECS_CACHE_KEY] = payload;
  return base;
}
