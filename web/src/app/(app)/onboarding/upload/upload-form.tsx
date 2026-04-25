'use client';

import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import { uploadAndParseResume, importParsedResume, type ParsedResume } from '@/actions/resume-import';
import { FileDrop } from '@/components/ui/file-drop';
import { Button } from '@/components/ui/button';
import { Spinner } from '@/components/ui/spinner';
import { Card, CardDescription, CardTitle } from '@/components/ui/card';

type Phase = 'idle' | 'parsing' | 'preview' | 'saving';

export function UploadResumeForm() {
  const router = useRouter();
  const [phase, setPhase] = useState<Phase>('idle');
  const [parsed, setParsed] = useState<ParsedResume | null>(null);
  const [meta, setMeta] = useState<{ pages: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  async function handleFile(file: File) {
    setError(null);
    setPhase('parsing');
    const fd = new FormData();
    fd.set('file', file);

    const r = await uploadAndParseResume(fd);
    if (!r.ok) {
      setError(r.error);
      setPhase('idle');
      return;
    }
    setParsed(r.data.parsed);
    setMeta({ pages: r.data.pages });
    setPhase('preview');
  }

  function handleConfirm() {
    if (!parsed) return;
    setPhase('saving');
    startTransition(async () => {
      const r = await importParsedResume(parsed);
      if (!r.ok) {
        setError(r.error);
        setPhase('preview');
        return;
      }
      router.push('/onboarding/review');
    });
  }

  function handleRetry() {
    setParsed(null);
    setMeta(null);
    setError(null);
    setPhase('idle');
  }

  if (phase === 'parsing') {
    return (
      <div className="flex flex-col items-center gap-3 rounded-xl border border-dashed border-foreground/20 px-6 py-16">
        <Spinner className="h-6 w-6" />
        <p className="text-sm text-foreground/70">AI 正在解析你的简历…</p>
        <p className="text-xs text-foreground/40">通常 10-30 秒，请勿关闭页面</p>
      </div>
    );
  }

  if (phase === 'preview' && parsed) {
    return (
      <div className="space-y-4">
        <Card>
          <CardTitle>解析完成</CardTitle>
          <CardDescription>
            共 {meta?.pages ?? '?'} 页，识别到{' '}
            <strong className="text-foreground">{parsed.experiences.length}</strong> 段经历，
            <strong className="text-foreground">{parsed.projects.length}</strong> 个项目，
            <strong className="text-foreground">{parsed.skills.length}</strong> 项技能。
          </CardDescription>
          <div className="mt-4 space-y-3 text-sm">
            <Field label="姓名" value={parsed.basics.name} />
            <Field label="一句话定位" value={parsed.basics.headline} />
            <Field label="邮箱 / 手机" value={`${parsed.basics.email} ${parsed.basics.phone}`} />
            {parsed.experiences.slice(0, 2).map((e, i) => (
              <Field key={i} label={`经历 ${i + 1}`} value={`${e.company} · ${e.title}`} />
            ))}
            {parsed.projects.slice(0, 2).map((p, i) => (
              <Field key={i} label={`项目 ${i + 1}`} value={p.title} />
            ))}
          </div>
        </Card>

        {error && (
          <p className="rounded-md bg-red-500/10 p-3 text-sm text-red-600">{error}</p>
        )}

        <div className="flex gap-3">
          <Button onClick={handleConfirm} loading={pending} disabled={pending}>
            导入并进入校对
          </Button>
          <Button variant="ghost" onClick={handleRetry} disabled={pending}>
            重新上传
          </Button>
        </div>
        <p className="text-xs text-foreground/50">
          导入后会替换你现有的经历和项目。下一步可以逐条编辑、增删。
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <FileDrop onFile={handleFile} />
      {error && (
        <p className="rounded-md bg-red-500/10 p-3 text-sm text-red-600">{error}</p>
      )}
    </div>
  );
}

function Field({ label, value }: { label: string; value: string }) {
  return (
    <div className="grid grid-cols-[100px_1fr] gap-3">
      <span className="text-foreground/50">{label}</span>
      <span className="text-foreground/90 truncate">{value || '—'}</span>
    </div>
  );
}
