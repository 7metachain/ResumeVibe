'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import {
  uploadAndParseResume,
  importParsedResume,
  type ParsedResume,
} from '@/actions/resume-import';
import { FileDrop } from '@/components/ui/file-drop';
import { Button } from '@/components/ui/button';
import { Card, CardDescription, CardTitle } from '@/components/ui/card';
import { Spinner } from '@/components/ui/spinner';

type Phase = 'idle' | 'parsing' | 'preview' | 'saving';

/**
 * Dashboard hero CTA — when the user has no materials yet, give them
 * upload-or-manual right at the top of the dashboard so they don't have
 * to dig into /onboarding/upload to get started.
 */
export function QuickStart() {
  const router = useRouter();
  const [phase, setPhase] = useState<Phase>('idle');
  const [parsed, setParsed] = useState<ParsedResume | null>(null);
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
    setPhase('preview');
  }

  function confirm() {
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

  return (
    <Card className="mt-8">
      <div className="grid gap-6 md:grid-cols-[1fr_280px]">
        <div>
          <CardTitle>第一步：建立你的素材库</CardTitle>
          <CardDescription>
            上传一份现有简历让 AI 自动整理，或者直接手动添加经历。素材库一次构建、多岗位复用。
          </CardDescription>

          {phase === 'idle' && (
            <div className="mt-4">
              <FileDrop onFile={handleFile} hint="拖拽 PDF 简历到这里，或点击选择文件" />
              {error && (
                <p className="mt-3 rounded-md bg-red-500/10 p-3 text-sm text-red-600">
                  {error}
                </p>
              )}
            </div>
          )}

          {phase === 'parsing' && (
            <div className="mt-4 flex items-center gap-3 rounded-lg border border-dashed border-foreground/20 px-4 py-8">
              <Spinner />
              <p className="text-sm text-foreground/70">AI 正在解析你的简历…通常 10-30 秒</p>
            </div>
          )}

          {phase === 'preview' && parsed && (
            <div className="mt-4 space-y-3">
              <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/5 p-4 text-sm">
                <p className="font-medium">解析成功</p>
                <p className="mt-1 text-foreground/70">
                  识别到 <strong>{parsed.experiences.length}</strong> 段经历、
                  <strong>{parsed.projects.length}</strong> 个项目、
                  <strong>{parsed.skills.length}</strong> 项技能
                </p>
              </div>
              {error && (
                <p className="rounded-md bg-red-500/10 p-3 text-sm text-red-600">{error}</p>
              )}
              <div className="flex gap-2">
                <Button onClick={confirm} loading={pending}>
                  导入并校对
                </Button>
                <Button variant="ghost" onClick={() => setPhase('idle')} disabled={pending}>
                  重新上传
                </Button>
              </div>
            </div>
          )}
        </div>

        <div className="border-l border-foreground/10 pl-6 max-md:border-l-0 max-md:border-t max-md:pl-0 max-md:pt-6">
          <p className="text-sm font-medium">没有现成的简历？</p>
          <p className="mt-2 text-xs text-foreground/60">
            手动添加你的工作经历、项目和教育背景，过程中 AI 不会改写你写的内容。
          </p>
          <Link href="/onboarding/review" className="mt-3 inline-block">
            <Button variant="secondary">手动填写素材</Button>
          </Link>
          <Link href="/onboarding" className="mt-2 inline-block text-xs text-foreground/50 underline-offset-2 hover:underline">
            查看完整 3 步引导 →
          </Link>
        </div>
      </div>
    </Card>
  );
}
