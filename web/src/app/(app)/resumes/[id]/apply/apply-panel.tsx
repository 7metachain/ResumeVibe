'use client';

import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import { generateGreetings, markApplied } from '@/actions/application';
import { Card, CardDescription, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Spinner } from '@/components/ui/spinner';
import { Textarea } from '@/components/ui/textarea';

export function ApplyPanel({
  resumeId,
  jobId,
  jobUrl,
}: {
  resumeId: string;
  jobId: string;
  jobUrl: string | null;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [greetingsLoading, setGreetingsLoading] = useState(false);
  const [greetings, setGreetings] = useState<string[] | null>(null);
  const [greetingsError, setGreetingsError] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [copiedIndex, setCopiedIndex] = useState<number | null>(null);

  async function loadGreetings() {
    setGreetingsError(null);
    setGreetingsLoading(true);
    const r = await generateGreetings(resumeId);
    setGreetingsLoading(false);
    if (!r.ok) setGreetingsError(r.error);
    else setGreetings(r.data.candidates);
  }

  async function copy(text: string, idx: number) {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedIndex(idx);
      setTimeout(() => setCopiedIndex(null), 1500);
    } catch {
      setGreetingsError('浏览器拦截了复制操作');
    }
  }

  function confirmApplied() {
    setError(null);
    startTransition(async () => {
      const r = await markApplied({ resumeId, jobId, note: note || undefined });
      if (!r.ok) setError(r.error);
      else router.push(`/applications/${r.data.applicationId}`);
    });
  }

  return (
    <div className="mt-6 space-y-4">
      {/* Step 1: PDF */}
      <Card>
        <CardTitle className="text-base">① 下载并检查 PDF</CardTitle>
        <CardDescription>投递前最后扫一眼有没有错别字。</CardDescription>
        <div className="mt-3">
          <a href={`/resumes/${resumeId}/pdf`} target="_blank" rel="noreferrer">
            <Button variant="secondary">下载 PDF</Button>
          </a>
        </div>
      </Card>

      {/* Step 2: Greeting */}
      <Card>
        <CardTitle className="text-base">② AI 招呼语候选</CardTitle>
        <CardDescription>3 条短语，挑一条复制到 BOSS 聊天框。</CardDescription>
        {!greetings && !greetingsLoading && (
          <div className="mt-3">
            <Button variant="secondary" onClick={loadGreetings}>
              生成 3 条招呼语
            </Button>
          </div>
        )}
        {greetingsLoading && (
          <div className="mt-3 flex items-center gap-2 text-sm text-foreground/60">
            <Spinner /> AI 生成中…
          </div>
        )}
        {greetingsError && (
          <p className="mt-3 text-sm text-red-600">{greetingsError}</p>
        )}
        {greetings && (
          <ul className="mt-3 space-y-2">
            {greetings.map((g, i) => (
              <li
                key={i}
                className="rounded-lg border border-foreground/10 p-3 text-sm leading-relaxed"
              >
                <p>{g}</p>
                <Button
                  variant="ghost"
                  size="sm"
                  className="mt-2"
                  onClick={() => copy(g, i)}
                >
                  {copiedIndex === i ? '已复制' : '复制'}
                </Button>
              </li>
            ))}
          </ul>
        )}
      </Card>

      {/* Step 3: Jump to BOSS */}
      <Card>
        <CardTitle className="text-base">③ 去原平台投递</CardTitle>
        <CardDescription>
          {jobUrl
            ? '在 BOSS 直聘原页粘贴招呼语 + 投递。'
            : '这条岗位是手动添加的，没有原页链接。请直接在你常用的招聘平台搜该岗位投递。'}
        </CardDescription>
        {jobUrl && (
          <div className="mt-3">
            <a href={jobUrl} target="_blank" rel="noreferrer">
              <Button>跳到原页投递 ↗</Button>
            </a>
          </div>
        )}
      </Card>

      {/* Step 4: Mark applied */}
      <Card>
        <CardTitle className="text-base">④ 投递完成后点击</CardTitle>
        <CardDescription>记录这条投递，开始追踪后续状态。</CardDescription>
        <Textarea
          rows={2}
          className="mt-3"
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="备注（可选）：例如「投了 HR 老张」「期望 30K」"
        />
        {error && (
          <p className="mt-3 text-sm text-red-600">{error}</p>
        )}
        <div className="mt-3">
          <Button onClick={confirmApplied} loading={pending}>
            我已投递
          </Button>
        </div>
      </Card>
    </div>
  );
}
