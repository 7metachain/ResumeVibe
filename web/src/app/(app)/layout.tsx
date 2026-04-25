import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { AppNavigation } from '@/components/app-navigation';
import { getOnboardingState, isOnboardingBypassed, normalizeAppPathname } from '@/lib/onboarding';

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const hdrs = await headers();
  const trimmed = hdrs.get('x-current-path')?.trim() ?? '';
  const pathname = trimmed ? normalizeAppPathname(trimmed) : null;

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    const next =
      pathname && pathname !== '/' && !pathname.startsWith('/login') && !pathname.startsWith('/auth')
        ? pathname
        : '/';
    redirect(`/login?next=${encodeURIComponent(next)}`);
  }

  const onboarding = await getOnboardingState(supabase, user.id);
  const nextHrefNorm = normalizeAppPathname(onboarding.nextHref);

  if (
    !onboarding.complete &&
    pathname != null &&
    pathname !== nextHrefNorm &&
    !isOnboardingBypassed(pathname)
  ) {
    redirect(onboarding.nextHref);
  }

  return (
    <div className="min-h-screen">
      <AppNavigation userEmail={user.email ?? ''} onboardingComplete={onboarding.complete} />
      <main>{children}</main>
    </div>
  );
}
