'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import type { Database } from '@/types/database';
import { JobRowWithShortlist } from '@/components/jobs/job-row-with-shortlist';
import { Badge } from '@/components/ui/badge';
import { Card, CardDescription, CardTitle } from '@/components/ui/card';

type JobRow = Pick<
  Database['public']['Tables']['jobs']['Row'],
  | 'id'
  | 'source'
  | 'title'
  | 'company'
  | 'city'
  | 'salary_text'
  | 'salary_min'
  | 'salary_max'
  | 'tags'
  | 'last_seen_at'
>;

/** 左侧待投：反选「已加入」后立即从本列表移除卡片，并与服务端 refresh 对齐。 */
export function JobsShortlistSidebar({ initialJobs }: { initialJobs: JobRow[] }) {
  const router = useRouter();
  const [jobs, setJobs] = useState<JobRow[]>(initialJobs);

  if (jobs.length === 0) {
    return (
      <Card className="border-dashed border-foreground/20 bg-foreground/[0.02] py-6 text-center">
        <CardTitle className="text-base">还没有待投</CardTitle>
        <CardDescription className="mt-1">
          在右侧列表点击「加入待投」，或从下方 AI 推荐里加入。
        </CardDescription>
      </Card>
    );
  }

  return (
    <ul className="space-y-3">
      {jobs.map((j) => (
        <li key={j.id}>
          <JobRowWithShortlist
            jobId={j.id}
            href={`/jobs/${j.id}`}
            initiallySaved
            onShortlistToggled={(nextSaved) => {
              if (!nextSaved) {
                setJobs((prev) => prev.filter((x) => x.id !== j.id));
              } else {
                router.refresh();
              }
            }}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <h3 className="truncate text-base font-semibold">{j.title}</h3>
                  {j.source === 'manual' && <Badge variant="info">手动</Badge>}
                </div>
                <p className="mt-1 truncate text-sm text-foreground/70">
                  {j.company}
                  {j.city ? ` · ${j.city}` : ''}
                </p>
              </div>
              <div className="shrink-0 text-right">
                <p className="text-sm font-medium text-foreground/90">
                  {j.salary_text ??
                    (j.salary_min && j.salary_max ? `${j.salary_min}-${j.salary_max}K` : '面议')}
                </p>
              </div>
            </div>
          </JobRowWithShortlist>
        </li>
      ))}
    </ul>
  );
}
