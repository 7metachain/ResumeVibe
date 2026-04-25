import Link from 'next/link';
import type { RecommendedJob } from '@/actions/jobs';
import { JobRowWithShortlist } from '@/components/jobs/job-row-with-shortlist';
import { Card, CardDescription, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';

export function RecommendedSection({
  items,
  savedJobIds,
}: {
  items: RecommendedJob[];
  savedJobIds: Set<string>;
}) {
  if (items.length === 0) {
    return (
      <Card className="text-center">
        <CardTitle>暂无规则推荐</CardTitle>
        <CardDescription>
          推荐会结合你的「求职意图」和素材技能，从岗位池里打分排序。可先完善意图与素材，或在右侧搜索并加入待投。
        </CardDescription>
        <div className="mt-4 flex flex-wrap justify-center gap-2">
          <Link href="/onboarding">
            <Button>去完善素材</Button>
          </Link>
          <Link href="/onboarding/intent">
            <Button variant="secondary">填写求职意图</Button>
          </Link>
        </div>
      </Card>
    );
  }

  return (
    <ul className="space-y-3">
      {items.map((j) => (
        <li key={j.id}>
          <JobRowWithShortlist
            jobId={j.id}
            href={`/jobs/${j.id}`}
            initiallySaved={savedJobIds.has(j.id)}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="truncate text-base font-semibold">{j.title}</h3>
                  <ScoreBadge score={j.score} />
                  {j.source === 'manual' && <Badge variant="info">手动</Badge>}
                </div>
                <p className="mt-1 truncate text-sm text-foreground/70">
                  {j.company}
                  {j.city ? ` · ${j.city}` : ''}
                </p>
                {j.matchReasons.length > 0 && (
                  <ul className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-xs text-foreground/60">
                    {j.matchReasons.map((r, i) => (
                      <li key={i}>· {r}</li>
                    ))}
                  </ul>
                )}
              </div>
              <div className="shrink-0 text-right">
                <p className="text-sm font-medium text-foreground/90">
                  {j.salary_text ??
                    (j.salary_min && j.salary_max
                      ? `${j.salary_min}-${j.salary_max}K`
                      : '面议')}
                </p>
              </div>
            </div>
          </JobRowWithShortlist>
        </li>
      ))}
    </ul>
  );
}

function ScoreBadge({ score }: { score: number }) {
  const variant: 'success' | 'info' | 'default' =
    score >= 12 ? 'success' : score >= 6 ? 'info' : 'default';
  const label = score >= 12 ? '强匹配' : score >= 6 ? '匹配' : '相关';
  return (
    <Badge variant={variant}>
      {label} · {score}
    </Badge>
  );
}
