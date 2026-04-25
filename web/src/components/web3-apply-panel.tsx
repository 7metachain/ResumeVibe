'use client';

import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import { mockBulkApplyWeb3Bundles } from '@/actions/web3Apply';
import type { Web3ApplyBundle } from '@/actions/web3Apply';
import { Button } from '@/components/ui/button';
import { Card, CardDescription, CardTitle } from '@/components/ui/card';

export function Web3ApplyPanel({ bundles }: { bundles: Web3ApplyBundle[] }) {
  const router = useRouter();
  const [msg, setMsg] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [pending, start] = useTransition();

  function run() {
    setMsg(null);
    start(async () => {
      const r = await mockBulkApplyWeb3Bundles();
      if (r.ok) {
        setMsg({
          kind: 'ok',
          text: `演示完成：新建 ${r.data.created} 条投递记录${r.data.skipped ? `，${r.data.skipped} 条跳过` : ''}。可在看板列中查看。`,
        });
        router.refresh();
      } else setMsg({ kind: 'err', text: r.error });
    });
  }

  if (bundles.length === 0) {
    return (
      <Card className="mt-6 border-dashed border-emerald-500/25 bg-emerald-500/[0.04]">
        <CardTitle className="text-base">Web3 一键投递（演示）</CardTitle>
        <CardDescription className="mt-2 text-sm">
          当前没有「已生成简历 + Web3 演示 JD + 尚未投递」的组合。请先到岗位市场将 Web3 演示岗加入待投并生成简历后，再回到此处。
        </CardDescription>
      </Card>
    );
  }

  return (
    <Card className="mt-6 border-emerald-500/25 bg-emerald-500/[0.06]">
      <CardTitle className="text-base">Web3 一键投递（演示）</CardTitle>
      <CardDescription className="mt-2 text-sm">
        以下为可被识别为 Web3 演示来源、且尚未写入投递记录的简历包。点击前请确认内容已改满意；点击后仅为本系统内「已投递」状态演示。
      </CardDescription>
      <ul className="mt-4 space-y-2 text-sm">
        {bundles.map((b) => (
          <li
            key={`${b.resumeId}-${b.jobId}`}
            className="flex flex-wrap justify-between gap-2 rounded-lg border border-foreground/10 bg-background px-3 py-2"
          >
            <span className="font-medium text-foreground">{b.company}</span>
            <span className="text-foreground/70">{b.jobTitle}</span>
          </li>
        ))}
      </ul>
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <Button onClick={run} loading={pending}>
          一键投递以上岗位（演示）
        </Button>
        {msg && (
          <span className={msg.kind === 'ok' ? 'text-sm text-emerald-600' : 'text-sm text-red-600'}>{msg.text}</span>
        )}
      </div>
    </Card>
  );
}
