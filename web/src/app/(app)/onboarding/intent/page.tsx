import Link from 'next/link';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { IntentForm } from './intent-form';

export default async function IntentPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login');

  const { data: intent } = await supabase
    .from('intents')
    .select('*')
    .eq('user_id', user.id)
    .maybeSingle();

  return (
    <div className="mx-auto max-w-3xl px-6 py-10">
      <Link
        href="/onboarding"
        className="text-sm text-foreground/60 hover:text-foreground"
      >
        ← 返回素材总览
      </Link>
      <h1 className="mt-4 text-3xl font-semibold">求职意图</h1>
      <p className="mt-2 text-sm text-foreground/60">
        告诉我们你的目标。AI 会基于素材库给你 5 个匹配方向，包括你可能没想到的。
      </p>

      <div className="mt-8">
        <IntentForm
          initial={{
            target_roles: intent?.target_roles ?? [],
            target_cities: intent?.target_cities ?? [],
            salary_min: intent?.salary_min ?? null,
            salary_max: intent?.salary_max ?? null,
            cross_tolerance: intent?.cross_tolerance ?? 'medium',
            exclude_companies: intent?.exclude_companies ?? [],
            notes: intent?.notes ?? '',
          }}
        />
      </div>
    </div>
  );
}
