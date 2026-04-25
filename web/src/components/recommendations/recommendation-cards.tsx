import Link from 'next/link';
import { Card, CardDescription, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { ShortlistJobButton } from '@/components/jobs/shortlist-job-button';
import { cn } from '@/lib/utils/cn';
import type {
  CachedJobRecommendation,
  RecommendJobsItem,
} from '@/lib/llm/prompts/recommendJobs';

export type JobRecommendation = CachedJobRecommendation;

function isV2(rec: JobRecommendation): rec is RecommendJobsItem {
  return 'job_id' in rec && typeof rec.job_id === 'string';
}

export function RecommendationCard({
  rec,
  jobMarketShortlist,
}: {
  rec: JobRecommendation;
  /** When set on岗位市场, v2 卡片可一键加入/移出待投 */
  jobMarketShortlist?: { initiallySaved: boolean };
}) {
  const variant: 'success' | 'info' | 'warning' =
    rec.type === 'high_match' ? 'success' : rec.type === 'cross_field' ? 'info' : 'warning';
  const typeLabel =
    rec.type === 'high_match' ? '高匹配' : rec.type === 'cross_field' ? '跨界' : '进阶';

  if (isV2(rec)) {
    const sub = [rec.job_company, rec.job_city, rec.job_salary_text].filter(Boolean).join(' · ');
    return (
      <Card>
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0 flex-1">
            <CardTitle className="text-base leading-snug">
              <Link
                href={`/jobs/${rec.job_id}`}
                className="text-foreground hover:underline"
              >
                {rec.job_title}
              </Link>
            </CardTitle>
            {sub ? (
              <p className="mt-1 truncate text-xs text-foreground/50" title={sub}>
                {sub}
              </p>
            ) : null}
          </div>
          <div className="flex shrink-0 flex-col items-end gap-2">
            <Badge variant={variant}>
              {typeLabel} · {Math.round(rec.match_score * 100)}%
            </Badge>
            {jobMarketShortlist ? (
              <ShortlistJobButton
                jobId={rec.job_id}
                initiallySaved={jobMarketShortlist.initiallySaved}
                compact
              />
            ) : null}
          </div>
        </div>
        <CardDescription className="mt-2 leading-relaxed">{rec.why}</CardDescription>
        {rec.suggested_keywords.length > 0 && (
          <div className="mt-3 flex flex-wrap gap-1">
            {rec.suggested_keywords.map((k) => (
              <Badge key={k}>{k}</Badge>
            ))}
          </div>
        )}
        <p className="mt-3 text-[11px] text-foreground/40">岗位市场真实 JD · 点标题查看全文</p>
      </Card>
    );
  }

  return (
    <Card>
      <div className="flex items-start justify-between gap-2">
        <CardTitle className="text-base">{rec.role}</CardTitle>
        <Badge variant={variant}>
          {typeLabel} · {Math.round(rec.match_score * 100)}%
        </Badge>
      </div>
      <CardDescription className="mt-2 leading-relaxed">{rec.why}</CardDescription>
      {rec.suggested_keywords.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-1">
          {rec.suggested_keywords.map((k) => (
            <Badge key={k}>{k}</Badge>
          ))}
        </div>
      )}
      <p className="mt-2 text-[11px] text-foreground/40">历史方向参考（无直达岗位链接）</p>
    </Card>
  );
}

export function RecommendationGrid({
  items,
  className,
  savedJobIdSet,
}: {
  items: JobRecommendation[];
  /** e.g. `grid-cols-1` for narrow sidebars */
  className?: string;
  /** When provided (e.g. 岗位市场), v2 卡片显示加入待投 */
  savedJobIdSet?: Set<string>;
}) {
  return (
    <div className={cn('grid gap-3 md:grid-cols-2', className)}>
      {items.map((r, i) => (
        <RecommendationCard
          key={isV2(r) ? r.job_id : `${r.role}-${i}`}
          rec={r}
          jobMarketShortlist={
            savedJobIdSet && isV2(r)
              ? { initiallySaved: savedJobIdSet.has(r.job_id) }
              : undefined
          }
        />
      ))}
    </div>
  );
}
