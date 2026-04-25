/**
 * When the public `jobs` pool has zero active rows (no scraper / empty DB),
 * seed a small set of realistic demo JDs so users can complete the journey:
 * 待投 → 分组 → 生成简历 → 投递追踪.
 *
 * Disable with env: SEED_DEMO_JOBS=0
 */
import { createServiceClient } from '@/lib/supabase/server';
import { getDemoJobSeedRows } from '@/lib/demo-job-seeds-data';

export { isDemoJobTags } from '@/lib/demo-job-seeds-data';

/**
 * If there are no active jobs in the pool, upsert demo rows (service role).
 * Idempotent via (source, source_id).
 */
export async function ensureDemoJobsSeeded(): Promise<void> {
  if (process.env.SEED_DEMO_JOBS === '0') return;

  const svc = createServiceClient();
  const { count, error } = await svc
    .from('jobs')
    .select('id', { count: 'exact', head: true })
    .neq('status', 'removed');

  if (error) return;
  if ((count ?? 0) > 0) return;

  const { error: upErr } = await svc.from('jobs').upsert(getDemoJobSeedRows(), { onConflict: 'source,source_id' });
  if (upErr) {
    console.error('[ensureDemoJobsSeeded]', upErr.message);
  }
}
