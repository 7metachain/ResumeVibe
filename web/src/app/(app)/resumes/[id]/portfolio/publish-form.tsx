'use client';

import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import { publishPortfolio } from '@/actions/portfolio';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';

interface Initial {
  selectedProjectIds: string[];
  theme: 'minimal' | 'cards';
  headline: string;
}

interface ProjectLite {
  id: string;
  title: string;
  summary: string | null;
  tech: string[];
}

export function PortfolioPublishForm({
  resumeId,
  allProjects,
  initial,
}: {
  resumeId: string;
  allProjects: ProjectLite[];
  initial: Initial;
}) {
  const router = useRouter();
  const [selected, setSelected] = useState<Set<string>>(new Set(initial.selectedProjectIds));
  const [theme, setTheme] = useState<'minimal' | 'cards'>(initial.theme);
  const [headline, setHeadline] = useState(initial.headline);
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function toggle(id: string) {
    setSelected((s) => {
      const next = new Set(s);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function publish() {
    setError(null);
    startTransition(async () => {
      const r = await publishPortfolio({
        resumeId,
        selectedProjectIds: [...selected],
        theme,
        headline: headline || undefined,
      });
      if (!r.ok) setError(r.error);
      else router.push(`/p/${r.data.slug}`);
    });
  }

  return (
    <div className="space-y-6">
      <div className="space-y-1.5">
        <Label>主页大标题（可选）</Label>
        <Input
          value={headline}
          onChange={(e) => setHeadline(e.target.value)}
          placeholder="留空则用简历中的定位语"
        />
      </div>

      <div>
        <Label>选择主题</Label>
        <div className="mt-2 grid gap-2 md:grid-cols-2">
          <ThemeCard
            name="minimal"
            label="极简"
            desc="单栏排版，黑白底，重内容"
            active={theme === 'minimal'}
            onClick={() => setTheme('minimal')}
          />
          <ThemeCard
            name="cards"
            label="卡片"
            desc="项目以卡片网格呈现，适合多媒体"
            active={theme === 'cards'}
            onClick={() => setTheme('cards')}
          />
        </div>
      </div>

      <div>
        <Label>展示哪些项目（最多 6 个建议值）</Label>
        {allProjects.length === 0 ? (
          <p className="mt-2 rounded-md border border-dashed border-foreground/20 px-4 py-6 text-center text-sm text-foreground/50">
            还没有项目。请到「我的简历 → 简历素材」补充后再来。
          </p>
        ) : (
          <ul className="mt-2 space-y-2">
            {allProjects.map((p) => (
              <li key={p.id}>
                <button
                  type="button"
                  onClick={() => toggle(p.id)}
                  className={
                    selected.has(p.id)
                      ? 'w-full rounded-lg border border-foreground/40 bg-foreground/5 p-3 text-left'
                      : 'w-full rounded-lg border border-foreground/15 p-3 text-left hover:border-foreground/40'
                  }
                >
                  <div className="flex items-start justify-between">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium">{p.title}</p>
                      {p.summary && (
                        <p className="mt-1 line-clamp-2 text-xs text-foreground/60">
                          {p.summary}
                        </p>
                      )}
                    </div>
                    <span className="shrink-0 text-xs text-foreground/50">
                      {selected.has(p.id) ? '✓ 已选' : '点击选择'}
                    </span>
                  </div>
                  {p.tech?.length > 0 && (
                    <div className="mt-2 flex flex-wrap gap-1">
                      {p.tech.slice(0, 5).map((t) => (
                        <Badge key={t}>{t}</Badge>
                      ))}
                    </div>
                  )}
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      {error && <p className="rounded-md bg-red-500/10 p-3 text-sm text-red-600">{error}</p>}

      <div className="flex justify-end">
        <Button onClick={publish} loading={pending}>
          发布并查看
        </Button>
      </div>
    </div>
  );
}

function ThemeCard({
  label,
  desc,
  active,
  onClick,
}: {
  name: string;
  label: string;
  desc: string;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={
        active
          ? 'rounded-lg border border-foreground bg-foreground/5 p-3 text-left'
          : 'rounded-lg border border-foreground/15 p-3 text-left hover:border-foreground/40'
      }
    >
      <p className="text-sm font-medium">{label}</p>
      <p className="mt-1 text-xs text-foreground/60">{desc}</p>
    </button>
  );
}
