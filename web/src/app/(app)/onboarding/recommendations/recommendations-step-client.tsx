'use client';

import { useRouter } from 'next/navigation';
import { useMemo, useState, useTransition } from 'react';
import { batchAddJobsToApplyShortlist } from '@/actions/savedApplyJobs';
import { completeRecommendationsOnboardingStep } from '@/actions/intent';
import { RecommendationGrid } from '@/components/recommendations/recommendation-cards';
import type { JobRecommendation } from '@/components/recommendations/recommendation-cards';
import { Button } from '@/components/ui/button';
import { Card, CardDescription, CardTitle } from '@/components/ui/card';

function v2JobIds(items: JobRecommendation[]): string[] {
  return items
    .filter((r): r is JobRecommendation & { job_id: string } => 'job_id' in r && typeof r.job_id === 'string')
    .map((r) => r.job_id);
}

export function RecommendationsStepClient({
  items,
  loadError,
}: {
  items: JobRecommendation[];
  loadError: string | null;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<string | null>(null);

  const jobIds = useMemo(() => v2JobIds(items), [items]);

  function finishAndGo(href: string) {
    setMsg(null);
    start(async () => {
      const done = await completeRecommendationsOnboardingStep();
      if (!done.ok) {
        setMsg(done.error);
        return;
      }
      router.push(href);
      router.refresh();
    });
  }

  function addAllAndContinue() {
    setMsg(null);
    start(async () => {
      if (jobIds.length > 0) {
        const batch = await batchAddJobsToApplyShortlist(jobIds);
        if (!batch.ok) {
          setMsg(batch.error);
          return;
        }
      }
      const done = await completeRecommendationsOnboardingStep();
      if (!done.ok) {
        setMsg(done.error);
        return;
      }
      router.push('/resumes#resume-jd-groups');
      router.refresh();
    });
  }

  return (
    <div className="space-y-8">
      {loadError ? (
        <Card className="border-amber-500/30 bg-amber-500/5">
          <CardTitle className="text-base">推荐暂时不可用</CardTitle>
          <CardDescription className="mt-1">{loadError}</CardDescription>
          <p className="mt-3 text-sm text-foreground/70">
            你可直接进入岗位市场自行搜索；或稍后再试推荐。
          </p>
        </Card>
      ) : items.length === 0 ? (
        <Card>
          <CardTitle className="text-base">当前没有可推荐的入库岗位</CardTitle>
          <CardDescription className="mt-1">
            请先到岗位市场等待数据同步，或手动搜索后再加入待投。
          </CardDescription>
        </Card>
      ) : (
        <section className="space-y-3">
          <h2 className="text-lg font-semibold">根据你的意向，推荐以下岗位</h2>
          <p className="text-sm text-foreground/60">
            可一键全部加入「待投」，或暂不添加，从右上角进入岗位市场继续浏览。
          </p>
          <RecommendationGrid items={items} />
        </section>
      )}

      {msg ? <p className="text-sm text-red-600">{msg}</p> : null}

      <div className="flex flex-wrap gap-3 border-t border-foreground/10 pt-6">
        {!loadError && items.length > 0 && jobIds.length > 0 ? (
          <Button onClick={addAllAndContinue} loading={pending} size="lg">
            全部加入待投并去生成简历
          </Button>
        ) : null}
        <Button variant="secondary" onClick={() => finishAndGo('/home')} loading={pending} size="lg">
          {items.length === 0 || loadError ? '进入首页' : '暂不添加，进入首页'}
        </Button>
        <Button
          variant="ghost"
          loading={pending}
          onClick={() => finishAndGo('/jobs')}
        >
          去岗位市场
        </Button>
      </div>
      <p className="text-xs text-foreground/45">
        「去岗位市场」与「进入首页」都会结束本引导步并解锁顶部导航。
      </p>
    </div>
  );
}
