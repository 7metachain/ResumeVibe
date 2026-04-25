'use client';

import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { useState, useTransition } from 'react';
import { generateResumeForJob } from '@/actions/resume';
import { Button } from '@/components/ui/button';
import { Spinner } from '@/components/ui/spinner';
import { Card, CardDescription, CardTitle } from '@/components/ui/card';

interface Item {
  id: string;
  label: string;
  sub?: string | null;
}

interface Props {
  jobId: string;
  baseResumeId?: string;
  jdGroupId?: string;
  generationKind?: 'full' | 'mother' | 'derived';
  parentResumeId?: string;
  experiences: Item[];
  projects: Item[];
  /** If non-null, only these IDs are pre-checked. null = check all. */
  preselectedExperienceIds: string[] | null;
  preselectedProjectIds: string[] | null;
}

export function GenerateForm({
  jobId,
  baseResumeId,
  jdGroupId,
  generationKind,
  parentResumeId,
  experiences,
  projects,
  preselectedExperienceIds,
  preselectedProjectIds,
}: Props) {
  const router = useRouter();
  const [expSel, setExpSel] = useState<Set<string>>(
    () =>
      new Set(
        preselectedExperienceIds ?? experiences.map((e) => e.id),
      ),
  );
  const [projSel, setProjSel] = useState<Set<string>>(
    () =>
      new Set(preselectedProjectIds ?? projects.map((p) => p.id)),
  );
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function toggle(set: Set<string>, setter: (s: Set<string>) => void, id: string) {
    const next = new Set(set);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setter(next);
  }

  function selectAll(items: Item[], setter: (s: Set<string>) => void) {
    setter(new Set(items.map((i) => i.id)));
  }

  function clearAll(setter: (s: Set<string>) => void) {
    setter(new Set());
  }

  function start() {
    setError(null);
    startTransition(async () => {
      const r = await generateResumeForJob({
        jobId,
        selectedExperienceIds: [...expSel],
        selectedProjectIds: [...projSel],
        baseResumeId,
        jdGroupId,
        generationKind,
        parentResumeId,
      });
      if (!r.ok) {
        setError(r.error);
        return;
      }
      router.push(`/resumes/${r.data.resumeId}`);
    });
  }

  const totalSelected = expSel.size + projSel.size;
  const noMaterials = experiences.length === 0 && projects.length === 0;

  if (noMaterials) {
    return (
      <Card>
        <CardTitle>素材库还是空的</CardTitle>
        <CardDescription>
          请先到「我的简历 → 简历素材」添加经历或项目，再回来生成简历。
        </CardDescription>
        <div className="mt-4">
          <Link href="/resumes?tab=materials">
            <Button>去简历素材</Button>
          </Link>
        </div>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      {(jdGroupId || generationKind === 'mother' || generationKind === 'derived') && (
        <div className="rounded-lg border border-foreground/15 bg-foreground/[0.03] px-4 py-3 text-sm text-foreground/75">
          {generationKind === 'mother' && (
            <p>
              将为当前分组生成<strong className="text-foreground">母简历</strong>
              ：后续同一公司下其它 JD 可用「派生」快速出稿（仍可在下一步勾选经历/项目）。
            </p>
          )}
          {generationKind === 'derived' && (
            <p>
              将以已有<strong className="text-foreground">母简历</strong>为蓝本，结合
              <strong className="text-foreground">当前 JD</strong> 做一次全量生成；请确认左侧经历/项目勾选与母稿一致或按需微调。
            </p>
          )}
          {generationKind === 'full' && jdGroupId && (
            <p>本岗位在分组内按「独立全量」生成（与组内其它 JD 无母稿依赖）。</p>
          )}
        </div>
      )}
      <p className="text-xs text-foreground/50">
        生成前请勾选要写入本份简历的经历与项目；不足时可先到「简历素材」Tab 补充，生成后仍可编辑、下载 PDF、分享作品集。
        勾选结果仅影响<strong className="text-foreground/75">本份生成稿</strong>，不会回写素材库。母稿 / 派生分组下，母简历可作为后续 JD 的参考母版。
      </p>
      <Section
        title="工作经历"
        items={experiences}
        selected={expSel}
        onToggle={(id) => toggle(expSel, setExpSel, id)}
        onSelectAll={() => selectAll(experiences, setExpSel)}
        onClear={() => clearAll(setExpSel)}
      />

      <Section
        title="项目作品"
        items={projects}
        selected={projSel}
        onToggle={(id) => toggle(projSel, setProjSel, id)}
        onSelectAll={() => selectAll(projects, setProjSel)}
        onClear={() => clearAll(setProjSel)}
      />

      {error && (
        <p className="rounded-md bg-red-500/10 p-3 text-sm text-red-600">{error}</p>
      )}

      <div className="sticky bottom-4 z-10 flex items-center justify-between gap-3 rounded-lg border border-foreground/10 bg-background/95 p-3 backdrop-blur">
        <p className="text-sm text-foreground/60">
          已选 <strong className="text-foreground">{totalSelected}</strong> 项 ·
          预计 15-30 秒生成
        </p>
        <div className="flex items-center gap-2">
          {pending && <Spinner />}
          <Button onClick={start} loading={pending} disabled={totalSelected === 0}>
            {pending ? 'AI 正在写简历…' : '开始生成'}
          </Button>
        </div>
      </div>
    </div>
  );
}

function Section({
  title,
  items,
  selected,
  onToggle,
  onSelectAll,
  onClear,
}: {
  title: string;
  items: Item[];
  selected: Set<string>;
  onToggle: (id: string) => void;
  onSelectAll: () => void;
  onClear: () => void;
}) {
  if (items.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-foreground/20 p-4 text-sm text-foreground/50">
        没有{title}。
      </div>
    );
  }

  return (
    <div className="rounded-xl border border-foreground/10 p-4">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold">
          {title}
          <span className="ml-2 text-xs font-normal text-foreground/50">
            {selected.size} / {items.length}
          </span>
        </h3>
        <div className="flex gap-1 text-xs">
          <button
            type="button"
            onClick={onSelectAll}
            className="text-foreground/60 underline-offset-2 hover:text-foreground hover:underline"
          >
            全选
          </button>
          <span className="text-foreground/20">|</span>
          <button
            type="button"
            onClick={onClear}
            className="text-foreground/60 underline-offset-2 hover:text-foreground hover:underline"
          >
            清空
          </button>
        </div>
      </div>
      <ul className="mt-3 space-y-1.5">
        {items.map((it) => {
          const checked = selected.has(it.id);
          return (
            <li key={it.id}>
              <button
                type="button"
                onClick={() => onToggle(it.id)}
                className={
                  checked
                    ? 'flex w-full items-start gap-3 rounded-md border border-foreground/30 bg-foreground/5 p-3 text-left'
                    : 'flex w-full items-start gap-3 rounded-md border border-foreground/10 p-3 text-left hover:border-foreground/30'
                }
              >
                <span
                  className={
                    checked
                      ? 'mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded border border-foreground bg-foreground text-[10px] text-background'
                      : 'mt-0.5 h-4 w-4 shrink-0 rounded border border-foreground/30'
                  }
                  aria-hidden
                >
                  {checked ? '✓' : ''}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{it.label}</p>
                  {it.sub && (
                    <p className="mt-0.5 truncate text-xs text-foreground/55">{it.sub}</p>
                  )}
                </div>
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
