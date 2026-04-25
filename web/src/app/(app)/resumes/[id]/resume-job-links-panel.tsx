'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { linkResumeToJobs, unlinkResumeJob } from '@/actions/resume';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

export type LinkedJob = { id: string; title: string; company: string };

export function ResumeJobLinksPanel({
  resumeId,
  primaryJobId,
  linkedJobs,
}: {
  resumeId: string;
  primaryJobId: string | null;
  linkedJobs: LinkedJob[];
}) {
  const router = useRouter();
  const [jobIdInput, setJobIdInput] = useState('');
  const [pending, setPending] = useState(false);
  const [msg, setMsg] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  async function addLinks() {
    setMsg(null);
    const raw = jobIdInput.trim();
    if (!raw) {
      setMsg({ kind: 'err', text: '请粘贴岗位 id（UUID）' });
      return;
    }
    const ids = raw
      .split(/[\s,;]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    setPending(true);
    const r = await linkResumeToJobs({ resumeId, jobIds: ids });
    setPending(false);
    if (!r.ok) setMsg({ kind: 'err', text: r.error });
    else {
      setMsg({ kind: 'ok', text: `已关联 ${r.data.linked} 条（重复 id 会自动跳过）` });
      setJobIdInput('');
      router.refresh();
    }
  }

  async function remove(jobId: string) {
    setMsg(null);
    setPending(true);
    const r = await unlinkResumeJob(resumeId, jobId);
    setPending(false);
    if (!r.ok) setMsg({ kind: 'err', text: r.error });
    else router.refresh();
  }

  return (
    <section className="rounded-xl border border-foreground/10 p-4">
      <h2 className="text-sm font-semibold text-foreground/90">关联 JD（一简历多岗）</h2>
      <p className="mt-1 text-xs text-foreground/50">
        用于记录这份简历还打算投哪些岗位（不改变已生成正文）。主 JD 为生成时针对的岗位
        {primaryJobId ? '（见页头）' : ''}。
      </p>
      <ul className="mt-3 space-y-2">
        {linkedJobs.map((j) => (
          <li
            key={j.id}
            className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-foreground/[0.03] px-3 py-2 text-sm"
          >
            <div className="min-w-0">
              <Link href={`/jobs/${j.id}`} className="font-medium text-foreground hover:underline">
                {j.title}
              </Link>
              <span className="text-foreground/55"> · {j.company}</span>
              {primaryJobId === j.id ? (
                <span className="ml-2 text-[10px] text-foreground/40">主 JD</span>
              ) : null}
            </div>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="shrink-0 text-xs text-foreground/60"
              disabled={pending}
              onClick={() => remove(j.id)}
            >
              解除
            </Button>
          </li>
        ))}
      </ul>
      <div className="mt-4 space-y-2 border-t border-foreground/10 pt-4">
        <Label className="text-xs text-foreground/60">从岗位详情 URL 复制 id，或多个 UUID 用空格/逗号分隔</Label>
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <Input
            value={jobIdInput}
            onChange={(e) => setJobIdInput(e.target.value)}
            placeholder="例：a1b2c3d-… 或打开 /jobs/&lt;id&gt; 复制"
            className="font-mono text-xs"
          />
          <Button type="button" size="sm" loading={pending} onClick={() => void addLinks()}>
            添加关联
          </Button>
        </div>
        <Link href="/jobs" className="inline-block text-xs text-foreground/50 hover:text-foreground">
          去岗位市场 →
        </Link>
      </div>
      {msg && (
        <p
          className={
            msg.kind === 'ok' ? 'mt-2 text-xs text-emerald-600' : 'mt-2 text-xs text-red-600'
          }
        >
          {msg.text}
        </p>
      )}
    </section>
  );
}
