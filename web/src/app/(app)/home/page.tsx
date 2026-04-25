import Link from 'next/link';
import { createClient } from '@/lib/supabase/server';
import { getHomeStats } from '@/actions/homeFeed';
import { listHomePlannerEntriesInRange, listAppliedCompanyNames } from '@/actions/homePlanner';
import { listResumesWithApplicationStatus } from '@/actions/resume';
import { getOnboardingState } from '@/lib/onboarding';
import { QuickStart } from '@/app/(app)/dashboard/quick-start';
import { HomePlannerCalendar } from '@/components/home-planner-calendar';
import { HomeResumeFilterTable } from '@/components/home-resume-filter-table';
import { Card, CardDescription, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';

function currentMonthRange() {
  const now = new Date();
  const year = now.getFullYear();
  const month = now.getMonth() + 1;
  const last = new Date(year, month, 0).getDate();
  const pad = (n: number) => String(n).padStart(2, '0');
  return {
    year,
    month,
    from: `${year}-${pad(month)}-01`,
    to: `${year}-${pad(month)}-${pad(last)}`,
  };
}

export default async function HomePage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const [onboarding, stats, companiesRes, resumes] = await Promise.all([
    getOnboardingState(supabase, user.id),
    getHomeStats(),
    listAppliedCompanyNames(),
    listResumesWithApplicationStatus(),
  ]);

  const [{ count: expCount }, { count: projCount }] = await Promise.all([
    supabase.from('experiences').select('id', { count: 'exact', head: true }).eq('user_id', user.id),
    supabase.from('projects').select('id', { count: 'exact', head: true }).eq('user_id', user.id),
  ]);
  const hasMaterial = (expCount ?? 0) > 0 || (projCount ?? 0) > 0;

  const cal = currentMonthRange();
  const plannerRes = await listHomePlannerEntriesInRange({ from: cal.from, to: cal.to });
  const plannerEntries = plannerRes.ok ? plannerRes.data : [];
  const appliedCompanies = companiesRes.ok ? companiesRes.data : [];

  const recentGenerations = [...resumes]
    .sort((a, b) => b.created_at.localeCompare(a.created_at))
    .slice(0, 8)
    .map((r) => ({
      id: r.id,
      created_at: r.created_at,
      headline: r.headline,
      job_title: r.job_title,
      job_company: r.job_company,
    }));

  return (
    <div className="mx-auto max-w-6xl px-6 pb-16 pt-8">
      <h1 className="text-3xl font-semibold">ResumeVibe</h1>
      <p className="mt-2 max-w-3xl text-sm text-foreground/60">
        顶部为<strong className="text-foreground/85">简历与投递数字概览</strong>；中为<strong className="text-foreground/85">求职日历</strong>
        （节假日 / 节气提示、待办与公司备忘）；下为<strong className="text-foreground/85">按投递状态筛选的简历表</strong>，与投递简历联动更新。
      </p>

      {!onboarding.complete ? (
        <Card className="mt-8">
          <CardTitle className="text-base">完成引导以解锁全部功能</CardTitle>
          <CardDescription className="mt-2">
            你还有待完成的入职引导步骤，完成后即可使用岗位市场、简历与投递。
          </CardDescription>
          <div className="mt-4">
            <Link href={onboarding.nextHref}>
              <Button>继续引导</Button>
            </Link>
          </div>
        </Card>
      ) : (
        <>
          <div className="mt-8 grid gap-4 md:grid-cols-4">
            <StatCard n={stats.resumes} label="已生成简历" />
            <StatCard n={stats.applications} label="投递记录" />
            <StatCard n={stats.interviewing} label="沟通 / 面试中" />
            <StatCard n={stats.offers} label="Offer" />
          </div>

          {!hasMaterial ? <QuickStart /> : null}

          <div className="mt-10">
            <HomePlannerCalendar
              initialYear={cal.year}
              initialMonth={cal.month}
              initialEntries={plannerEntries}
              appliedCompanyNames={appliedCompanies}
              recentGenerations={recentGenerations}
            />
          </div>

          <div className="mt-10">
            <HomeResumeFilterTable resumes={resumes} />
          </div>
        </>
      )}
    </div>
  );
}

function StatCard({ n, label }: { n: number; label: string }) {
  return (
    <div className="rounded-xl border border-foreground/10 p-4">
      <p className="text-2xl font-semibold">{n}</p>
      <p className="mt-1 text-xs text-foreground/55">{label}</p>
    </div>
  );
}
