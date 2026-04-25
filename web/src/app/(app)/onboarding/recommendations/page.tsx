import { redirect } from 'next/navigation';
import Link from 'next/link';
import { createClient } from '@/lib/supabase/server';
import { getOnboardingState } from '@/lib/onboarding';
import { getJobRecommendations, saveJobRecommendationsCache } from '@/actions/intent';
import { RecommendationsStepClient } from './recommendations-step-client';

export default async function OnboardingRecommendationsPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login');

  const onboarding = await getOnboardingState(supabase, user.id);
  if (!onboarding.hasMaterial) redirect(onboarding.nextHref);
  if (!onboarding.hasIntent) redirect('/onboarding/intent');
  if (onboarding.hasRecommendationsOnboarding) redirect('/home');

  const rec = await getJobRecommendations();
  const items = rec.ok ? rec.data.recommendations : [];
  if (rec.ok) {
    await saveJobRecommendationsCache(rec.data);
  }

  return (
    <div className="mx-auto max-w-4xl px-6 py-10">
      <Link href="/onboarding/intent" className="text-sm text-foreground/60 hover:text-foreground">
        ← 修改求职意图
      </Link>
      <h1 className="mt-4 text-3xl font-semibold">推荐岗位</h1>
      <p className="mt-2 text-sm text-foreground/60">
        PRD 0.3：基于你已填的意向，从岗位池匹配一批 JD。可批量加入待投后去「我的简历 → 生成简历」，也可跳过直接去岗位市场。
      </p>

      <div className="mt-10">
        <RecommendationsStepClient items={items} loadError={rec.ok ? null : rec.error} />
      </div>
    </div>
  );
}
