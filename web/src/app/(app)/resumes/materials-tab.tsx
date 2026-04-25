import { createClient } from '@/lib/supabase/server';
import { parseRefinementsCache } from '@/lib/refinements-cache';
import { MaterialsDashboard } from '@/app/(app)/materials/materials-dashboard';

export async function MaterialsResumeTab() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const [{ data: profile }, { data: experiences }, { data: projects }, expCountRes, projCountRes] =
    await Promise.all([
      supabase.from('profiles').select('name,basics_jsonb').eq('user_id', user.id).maybeSingle(),
      supabase
        .from('experiences')
        .select('id,title,company')
        .eq('user_id', user.id)
        .order('display_order')
        .limit(8),
      supabase
        .from('projects')
        .select('id,title')
        .eq('user_id', user.id)
        .order('display_order')
        .limit(8),
      supabase.from('experiences').select('id', { count: 'exact', head: true }).eq('user_id', user.id),
      supabase.from('projects').select('id', { count: 'exact', head: true }).eq('user_id', user.id),
    ]);

  const initialRefinements = parseRefinementsCache(profile?.basics_jsonb);

  return (
    <MaterialsDashboard
      key={initialRefinements?.cached_at ?? 'no-refinements-cache'}
      embedded
      initialRefinements={initialRefinements}
      profileName={profile?.name ?? null}
      experiences={experiences ?? []}
      projects={projects ?? []}
      expCount={expCountRes.count ?? 0}
      projCount={projCountRes.count ?? 0}
    />
  );
}
