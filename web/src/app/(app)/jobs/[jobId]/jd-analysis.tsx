'use client';

import { useState, useTransition } from 'react';
import { parseJobJD } from '@/actions/jobs';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Spinner } from '@/components/ui/spinner';
import type { JdParsed } from '@/types/database';

interface Props {
  jobId: string;
  initialParsed: JdParsed | null;
  canParse: boolean;
}

export function JdAnalysis({ jobId, initialParsed, canParse }: Props) {
  const [parsed, setParsed] = useState<JdParsed | null>(initialParsed);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function trigger() {
    setError(null);
    startTransition(async () => {
      const r = await parseJobJD(jobId);
      if (!r.ok) setError(r.error);
      else setParsed(r.data);
    });
  }

  if (!parsed) {
    return (
      <section className="mt-8 rounded-xl border border-dashed border-foreground/15 p-5">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold">AI 分析这份 JD</h2>
            <p className="mt-1 text-sm text-foreground/60">
              抽取硬技能、职责、潜在的"危险信号"，用来生成定制简历。
            </p>
          </div>
          <Button onClick={trigger} loading={pending} disabled={!canParse}>
            {pending ? '分析中…' : '开始分析'}
          </Button>
        </div>
        {error && <p className="mt-3 text-sm text-red-600">{error}</p>}
        {pending && (
          <div className="mt-3 flex items-center gap-2 text-sm text-foreground/50">
            <Spinner /> 通常 5-10 秒
          </div>
        )}
      </section>
    );
  }

  return (
    <section className="mt-8 space-y-4 rounded-xl border border-foreground/10 p-5">
      <div className="flex items-baseline justify-between">
        <h2 className="text-base font-semibold">AI 分析</h2>
        <span className="text-xs text-foreground/40">
          已缓存 · {parsed.role} · {LEVEL_LABEL[parsed.level]}
        </span>
      </div>

      <Block label="必备技能">
        {parsed.must_skills.length > 0 ? (
          <div className="flex flex-wrap gap-1">
            {parsed.must_skills.map((s) => (
              <Badge key={s} variant="success">
                {s}
              </Badge>
            ))}
          </div>
        ) : (
          <Empty />
        )}
      </Block>

      <Block label="加分项">
        {parsed.nice_skills.length > 0 ? (
          <div className="flex flex-wrap gap-1">
            {parsed.nice_skills.map((s) => (
              <Badge key={s} variant="info">
                {s}
              </Badge>
            ))}
          </div>
        ) : (
          <Empty />
        )}
      </Block>

      <Block label="主要职责">
        {parsed.responsibilities.length > 0 ? (
          <ul className="list-disc space-y-1 pl-5 text-sm text-foreground/80">
            {parsed.responsibilities.map((r, i) => (
              <li key={i}>{r}</li>
            ))}
          </ul>
        ) : (
          <Empty />
        )}
      </Block>

      {parsed.red_flags && parsed.red_flags.length > 0 && (
        <Block label="⚠️ 注意事项">
          <ul className="list-disc space-y-1 pl-5 text-sm text-amber-700 dark:text-amber-300">
            {parsed.red_flags.map((r, i) => (
              <li key={i}>{r}</li>
            ))}
          </ul>
        </Block>
      )}
    </section>
  );
}

function Block({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <p className="text-xs font-medium uppercase tracking-wide text-foreground/50">
        {label}
      </p>
      <div className="mt-2">{children}</div>
    </div>
  );
}

function Empty() {
  return <p className="text-sm text-foreground/40">—</p>;
}

const LEVEL_LABEL: Record<JdParsed['level'], string> = {
  junior: '初级',
  mid: '中级',
  senior: '资深',
  lead: '负责人',
};
