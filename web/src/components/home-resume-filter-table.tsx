'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';
import type { ResumeListItemWithStatus } from '@/actions/resume';
import type { ApplicationStatus } from '@/types/database';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card, CardDescription, CardTitle } from '@/components/ui/card';

const STATUS_GROUPS: { id: string; label: string; statuses?: ApplicationStatus[] }[] = [
  { id: 'all', label: '全部' },
  { id: 'none', label: '未关联投递' },
  { id: 'applied', label: '已投递', statuses: ['applied', 'viewed'] },
  { id: 'progress', label: '沟通 / 面试', statuses: ['chatting', 'interview_1', 'interview_2', 'interview_final'] },
  { id: 'offer', label: 'Offer', statuses: ['offer'] },
  { id: 'closed', label: '已关闭', statuses: ['rejected', 'ghosted', 'draft'] },
];

function kindBadge(k: 'full' | 'mother' | 'derived') {
  if (k === 'mother') return <Badge variant="success">母简历</Badge>;
  if (k === 'derived') return <Badge variant="info">派生</Badge>;
  return <Badge variant="secondary">独立全量</Badge>;
}

export function HomeResumeFilterTable({ resumes }: { resumes: ResumeListItemWithStatus[] }) {
  const [filter, setFilter] = useState('all');

  const filtered = useMemo(() => {
    if (filter === 'all') return resumes;
    if (filter === 'none') return resumes.filter((r) => !r.application);
    const g = STATUS_GROUPS.find((x) => x.id === filter);
    const st = g?.statuses;
    if (!st?.length) return resumes;
    return resumes.filter((r) => r.application && st.includes(r.application.status));
  }, [resumes, filter]);

  if (resumes.length === 0) {
    return (
      <Card className="border-dashed border-foreground/20 p-8 text-center">
        <CardTitle className="text-base">还没有简历</CardTitle>
        <CardDescription className="mt-2">
          在「我的简历 → 生成简历」按待投 JD 生成后，会在此按投递状态展示。
        </CardDescription>
        <div className="mt-4">
          <Link href="/resumes#resume-jd-groups">
            <Button>去生成简历</Button>
          </Link>
        </div>
      </Card>
    );
  }

  return (
    <Card className="overflow-hidden p-0">
      <div className="border-b border-foreground/10 px-5 py-4">
        <CardTitle className="text-base">简历一览</CardTitle>
        <CardDescription className="mt-1 text-xs">
          按投递追踪状态筛选；数据与「我的简历」列表一致，随投递更新。
        </CardDescription>
        <div className="mt-3 flex flex-wrap gap-2">
          {STATUS_GROUPS.map((g) => (
            <Button
              key={g.id}
              type="button"
              size="sm"
              variant={filter === g.id ? 'primary' : 'secondary'}
              onClick={() => setFilter(g.id)}
            >
              {g.label}
            </Button>
          ))}
        </div>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[560px] text-left text-sm">
          <thead className="border-b border-foreground/10 bg-foreground/[0.03] text-xs text-foreground/50">
            <tr>
              <th className="px-4 py-3 font-medium">创建时间</th>
              <th className="px-4 py-3 font-medium">标题</th>
              <th className="px-4 py-3 font-medium">主岗位</th>
              <th className="px-4 py-3 font-medium">类型</th>
              <th className="px-4 py-3 font-medium">投递状态</th>
              <th className="px-4 py-3 font-medium">岗位信息</th>
              <th className="px-4 py-3 font-medium">操作</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((r) => (
              <tr key={r.id} className="border-b border-foreground/5 last:border-0">
                <td className="whitespace-nowrap px-4 py-3 text-foreground/60">
                  {new Date(r.created_at).toLocaleDateString('zh-CN')}
                </td>
                <td className="max-w-[180px] px-4 py-3">
                  <span className="line-clamp-2 text-foreground">{r.headline || '（无标题）'}</span>
                </td>
                <td className="max-w-[200px] px-4 py-3 text-foreground/80">
                  <span className="line-clamp-2">
                    {r.job_title ?? '—'}
                    {r.job_company ? <span className="text-foreground/50"> · {r.job_company}</span> : null}
                  </span>
                </td>
                <td className="whitespace-nowrap px-4 py-3">{kindBadge(r.generation_kind)}</td>
                <td className="whitespace-nowrap px-4 py-3">
                  {r.application ? (
                    <Link href={`/applications/${r.application.id}`}>
                      <Badge variant="info">{r.application.statusLabel}</Badge>
                    </Link>
                  ) : (
                    <span className="text-foreground/40">未关联</span>
                  )}
                </td>
                <td className="whitespace-nowrap px-4 py-3">
                  {r.job_id ? (
                    <Link href={`/jobs/${r.job_id}`}>
                      <Button variant="ghost" size="sm">
                        补充 / 核对
                      </Button>
                    </Link>
                  ) : (
                    <span className="text-foreground/35">—</span>
                  )}
                </td>
                <td className="whitespace-nowrap px-4 py-3">
                  <Link href={`/resumes/${r.id}`}>
                    <Button variant="ghost" size="sm">
                      打开
                    </Button>
                  </Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {filtered.length === 0 && (
          <p className="px-5 py-6 text-center text-sm text-foreground/50">当前筛选下没有简历。</p>
        )}
      </div>
    </Card>
  );
}
