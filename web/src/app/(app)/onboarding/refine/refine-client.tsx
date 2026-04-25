'use client';

import Link from 'next/link';
import { useEffect, useState, useTransition } from 'react';
import { getRefinements } from '@/actions/refine';
import { Card, CardDescription, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Spinner } from '@/components/ui/spinner';
import type {
  RefinementSuggestion,
  SuggestRefinementsOutput,
} from '@/lib/llm/prompts/suggestRefinements';

export function RefineClient() {
  const [data, setData] = useState<SuggestRefinementsOutput | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  // Auto-trigger on mount — entering this page implies "I want suggestions".
  // Refresh button below lets the user re-run if they've made changes.
  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function load() {
    setError(null);
    startTransition(async () => {
      const r = await getRefinements();
      if (!r.ok) setError(r.error);
      else setData(r.data);
    });
  }

  if (pending && !data) {
    return (
      <Card className="flex items-center gap-3">
        <Spinner />
        <div>
          <CardTitle className="text-base">AI 正在深挖你的素材…</CardTitle>
          <CardDescription>通常 5-15 秒</CardDescription>
        </div>
      </Card>
    );
  }

  if (error) {
    return (
      <Card className="border-red-500/30 bg-red-500/5">
        <CardTitle>分析失败</CardTitle>
        <CardDescription>{error}</CardDescription>
        <div className="mt-4">
          <Button variant="secondary" onClick={load}>
            重试
          </Button>
        </div>
      </Card>
    );
  }

  if (!data) return null;

  const { suggestions, overall_note } = data;

  return (
    <div className="space-y-4">
      {overall_note && (
        <Card className="border-foreground/15 bg-foreground/[0.03]">
          <CardTitle className="text-base">AI 整体评估</CardTitle>
          <CardDescription>{overall_note}</CardDescription>
        </Card>
      )}

      {suggestions.length === 0 ? (
        <Card className="border-emerald-500/30 bg-emerald-500/5">
          <CardTitle>素材已经很饱满</CardTitle>
          <CardDescription>
            没有需要追问的内容。可以直接进入下一步设置求职意图。
          </CardDescription>
        </Card>
      ) : (
        <div className="space-y-3">
          <p className="text-sm text-foreground/60">
            共 {suggestions.length} 个追问。点击「去补充」会跳到对应位置。
          </p>
          {suggestions.map((s, i) => (
            <SuggestionCard key={i} suggestion={s} />
          ))}
        </div>
      )}

      <div className="flex justify-end">
        <Button variant="ghost" size="sm" onClick={load} loading={pending}>
          刷新追问
        </Button>
      </div>
    </div>
  );
}

function SuggestionCard({ suggestion }: { suggestion: RefinementSuggestion }) {
  const variant = KIND_VARIANT[suggestion.kind];
  // target format: "exp:<id>" / "proj:<id>" / "profile"
  // Deep-link back to /onboarding/review with anchor; the review page renders
  // experiences/projects with stable id-based anchors so the browser scrolls.
  const reviewHref = '/onboarding/review';
  return (
    <Card>
      <div className="flex items-start gap-3">
        <Badge variant={variant.color}>{variant.label}</Badge>
        <div className="min-w-0 flex-1">
          <p className="text-xs uppercase tracking-wide text-foreground/45">
            {suggestion.target_label}
          </p>
          <p className="mt-1 text-base font-medium leading-relaxed">{suggestion.question}</p>
          {suggestion.example && (
            <p className="mt-2 text-sm text-foreground/55">
              <span className="text-foreground/40">范例：</span>
              {suggestion.example}
            </p>
          )}
        </div>
        <Link href={reviewHref}>
          <Button variant="secondary" size="sm">
            去补充
          </Button>
        </Link>
      </div>
    </Card>
  );
}

const KIND_VARIANT: Record<
  RefinementSuggestion['kind'],
  { label: string; color: 'success' | 'warning' | 'info' | 'default' }
> = {
  number: { label: '缺数字', color: 'warning' },
  tool: { label: '缺工具栈', color: 'info' },
  outcome: { label: '缺成果', color: 'success' },
  collab: { label: '缺协作', color: 'info' },
  other: { label: '其他', color: 'default' },
};
