'use client';

import { useRouter } from 'next/navigation';
import { useTransition } from 'react';
import { updateResumeJdGroupStrategy } from '@/actions/resumeWorkspace';
import { Label } from '@/components/ui/label';

export function ResumeJdGroupStrategyControl({
  groupId,
  strategy,
}: {
  groupId: string;
  strategy: 'mother_cluster' | 'independent_each';
}) {
  const router = useRouter();
  const [pending, start] = useTransition();

  return (
    <div className="mt-3 flex max-w-xl flex-col gap-1.5">
      <Label htmlFor={`jd-strategy-${groupId}`} className="text-xs font-normal text-foreground/55">
        该公司待投 JD 的简历生成方式
      </Label>
      <select
        id={`jd-strategy-${groupId}`}
        className="rounded-md border border-foreground/15 bg-background px-3 py-2 text-sm text-foreground disabled:opacity-50"
        value={strategy}
        disabled={pending}
        onChange={(e) => {
          const v = e.target.value as 'mother_cluster' | 'independent_each';
          start(async () => {
            const r = await updateResumeJdGroupStrategy({ groupId, strategy: v });
            if (r.ok) router.refresh();
          });
        }}
      >
        <option value="mother_cluster">
          一母多胎：先为该公司生成一份「母简历」，其余 JD 在此基础上派生微调
        </option>
        <option value="independent_each">独立全量：该公司下每个 JD 各生成一份完整简历</option>
      </select>
    </div>
  );
}
