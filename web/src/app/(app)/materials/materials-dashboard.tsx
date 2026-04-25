'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState, useTransition } from 'react';
import { refreshRefinementsCacheAndPersist } from '@/actions/refine';
import { Card, CardDescription, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Spinner } from '@/components/ui/spinner';
import { cn } from '@/lib/utils/cn';
import type { RefinementsCachePayload } from '@/lib/refinements-cache';
import type { SuggestRefinementsOutput } from '@/lib/llm/prompts/suggestRefinements';

type ExpRow = { id: string; title: string; company: string };
type ProjRow = { id: string; title: string };

const KIND_LABEL: Record<string, string> = {
  number: '数字',
  tool: '工具',
  collab: '协作',
  outcome: '成果',
  other: '其他',
};

export function MaterialsDashboard(props: {
  /** 嵌入「我的简历」Tab 时隐藏大标题外层间距，并微调文案 */
  embedded?: boolean;
  initialRefinements: RefinementsCachePayload | null;
  profileName: string | null;
  experiences: ExpRow[];
  projects: ProjRow[];
  expCount: number;
  projCount: number;
}) {
  const router = useRouter();
  const [refine, setRefine] = useState<RefinementsCachePayload | null>(() => props.initialRefinements);
  const [refineErr, setRefineErr] = useState<string | null>(null);
  const [refinePending, startRefine] = useTransition();
  /** 仅首轮无缓存时拉取 AI 建议；岗位池推荐只在引导 / 岗位市场出现。 */
  const [bootPending, setBootPending] = useState(() => props.initialRefinements == null);

  const runRefinePersist = useCallback(() => {
    setRefineErr(null);
    startRefine(async () => {
      const r = await refreshRefinementsCacheAndPersist();
      if (!r.ok) {
        setRefineErr(r.error);
        return;
      }
      const payload: RefinementsCachePayload = {
        ...r.data,
        cached_at: new Date().toISOString(),
      };
      setRefine(payload);
      router.refresh();
    });
  }, [router]);

  useEffect(() => {
    const hadRefineCache = props.initialRefinements != null;
    if (hadRefineCache) return;

    let cancelled = false;
    async function boot() {
      setBootPending(true);
      setRefineErr(null);
      const refineR = await refreshRefinementsCacheAndPersist();
      if (cancelled) return;

      if (refineR.ok) {
        setRefine({
          ...refineR.data,
          cached_at: new Date().toISOString(),
        });
        router.refresh();
      } else {
        setRefineErr(refineR.error);
      }
      setBootPending(false);
    }
    void boot();
    return () => {
      cancelled = true;
    };
    // Intentionally once on mount: avoids duplicate LLM when RSC re-renders after router.refresh().
    // eslint-disable-next-line react-hooks/exhaustive-deps -- bootstrap uses initial SSR props only
  }, []);

  const refineBody: SuggestRefinementsOutput | null = refine
    ? { suggestions: refine.suggestions, overall_note: refine.overall_note }
    : null;

  const embedded = props.embedded ?? false;

  return (
    <div className={cn('mx-auto max-w-4xl px-6', embedded ? 'py-4' : 'py-10')}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          {embedded ? (
            <h2 className="text-lg font-semibold text-foreground">简历素材</h2>
          ) : (
            <h1 className="text-3xl font-semibold">我的素材</h1>
          )}
          <p className="mt-1 text-sm text-foreground/60">
            {props.profileName ? `${props.profileName}，` : ''}
            共 {props.expCount} 段经历、{props.projCount} 个项目 · 素材库与意图已就绪
          </p>
          {embedded && (
            <p className="mt-2 text-xs text-foreground/45">
              与「生成简历」共用同一套数据；导入与校对入口如下。
            </p>
          )}
        </div>
        <Link href="/onboarding/review" className="text-sm text-foreground/60 hover:text-foreground">
          编辑校对 →
        </Link>
      </div>

      <Card className="mt-6 border-foreground/10 py-3">
        <div className="flex flex-col gap-2 px-4 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
          <span className="text-xs font-medium uppercase tracking-wide text-foreground/45">
            维护引导
          </span>
          <div className="flex flex-wrap gap-2">
            <Link href="/onboarding/upload">
              <Button variant="secondary" size="sm">
                导入 / 上传
              </Button>
            </Link>
            <Link href="/onboarding/refine">
              <Button variant="secondary" size="sm">
                AI 深挖
              </Button>
            </Link>
            <Link href="/onboarding/intent">
              <Button variant="secondary" size="sm">
                求职意图
              </Button>
            </Link>
          </div>
        </div>
      </Card>

      <section className="mt-8 space-y-3">
        <h2 className="text-lg font-semibold">素材概览</h2>
        <div className="grid gap-3 md:grid-cols-2">
          <Card>
            <CardTitle className="text-base">经历</CardTitle>
            <CardDescription>{props.expCount} 条</CardDescription>
            <ul className="mt-3 space-y-1 text-sm text-foreground/80">
              {props.experiences.map((e) => (
                <li key={e.id} className="truncate">
                  {e.company} · {e.title}
                </li>
              ))}
              {props.expCount > props.experiences.length && (
                <li className="text-foreground/45">…</li>
              )}
            </ul>
          </Card>
          <Card>
            <CardTitle className="text-base">项目</CardTitle>
            <CardDescription>{props.projCount} 条</CardDescription>
            <ul className="mt-3 space-y-1 text-sm text-foreground/80">
              {props.projects.map((p) => (
                <li key={p.id} className="truncate">
                  {p.title}
                </li>
              ))}
              {props.projCount > props.projects.length && (
                <li className="text-foreground/45">…</li>
              )}
            </ul>
          </Card>
        </div>
      </section>

      <section className="mt-10 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-semibold">AI 建议修改点</h2>
          <Button
            variant="secondary"
            size="sm"
            loading={refinePending}
            onClick={() => runRefinePersist()}
          >
            刷新建议
          </Button>
        </div>
        {refineErr && (
          <p className="rounded-md bg-red-500/10 p-3 text-sm text-red-600">{refineErr}</p>
        )}
        {bootPending && !refineBody && (
          <Card className="flex items-center gap-3">
            <Spinner />
            <CardDescription>正在拉取 AI 建议…</CardDescription>
          </Card>
        )}
        {refineBody && (
          <div className="space-y-3">
            <p className="text-sm text-foreground/70">{refineBody.overall_note}</p>
            {refine?.cached_at && (
              <p className="text-xs text-foreground/40">
                缓存于 {new Date(refine.cached_at).toLocaleString('zh-CN')}
              </p>
            )}
            <ul className="space-y-2">
              {refineBody.suggestions.map((s, i) => (
                <li
                  key={`${s.target}-${i}`}
                  className="rounded-lg border border-foreground/10 px-3 py-2 text-sm"
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant="info">{KIND_LABEL[s.kind] ?? s.kind}</Badge>
                    <span className="text-foreground/55">{s.target_label}</span>
                  </div>
                  <p className="mt-1 text-foreground/90">{s.question}</p>
                  {s.example && (
                    <p className="mt-1 text-xs text-foreground/45">例如：{s.example}</p>
                  )}
                </li>
              ))}
            </ul>
          </div>
        )}
        {!bootPending && !refineBody && !refineErr && (
          <Card>
            <CardDescription>暂无建议，可点击「刷新建议」重试。</CardDescription>
          </Card>
        )}
      </section>
    </div>
  );
}
