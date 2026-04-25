'use client';

import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import { createResumeJdGroupWithJob, moveResumeJdGroupJob } from '@/actions/resumeWorkspace';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

export function MoveJobToGroupControl({
  jobId,
  currentGroupId,
  groups,
}: {
  jobId: string;
  currentGroupId: string;
  groups: { id: string; label: string }[];
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [showNew, setShowNew] = useState(false);
  const [newName, setNewName] = useState('');
  const [error, setError] = useState<string | null>(null);

  const otherGroups = groups.filter((g) => g.id !== currentGroupId);

  return (
    <div className="mt-2 flex flex-col gap-2 border-t border-foreground/10 pt-3 sm:flex-row sm:flex-wrap sm:items-end">
      <div className="flex min-w-[12rem] flex-1 flex-col gap-1">
        <Label className="text-xs font-normal text-foreground/55">移到其它分组</Label>
        <select
          className="rounded-md border border-foreground/15 bg-background px-3 py-2 text-sm text-foreground disabled:opacity-50"
          defaultValue=""
          disabled={pending || otherGroups.length === 0}
          onChange={(e) => {
            const to = e.target.value;
            e.currentTarget.value = '';
            if (!to) return;
            start(async () => {
              setError(null);
              const r = await moveResumeJdGroupJob({ jobId, toGroupId: to });
              if (!r.ok) setError(r.error);
              else router.refresh();
            });
          }}
        >
          <option value="">
            {otherGroups.length === 0 ? '暂无其它分组' : '选择目标分组…'}
          </option>
          {otherGroups.map((g) => (
            <option key={g.id} value={g.id}>
              {g.label}
            </option>
          ))}
        </select>
      </div>
      {!showNew ? (
        <Button type="button" variant="secondary" size="sm" onClick={() => setShowNew(true)}>
          新建分组并移入
        </Button>
      ) : (
        <div className="flex flex-wrap items-end gap-2">
          <Input
            placeholder="新公司 / 分组显示名"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            className="w-44"
            disabled={pending}
          />
          <Button
            type="button"
            size="sm"
            disabled={pending || !newName.trim()}
            onClick={() =>
              start(async () => {
                setError(null);
                const r = await createResumeJdGroupWithJob({
                  jobId,
                  displayCompany: newName.trim(),
                });
                if (!r.ok) setError(r.error);
                else {
                  setNewName('');
                  setShowNew(false);
                  router.refresh();
                }
              })
            }
          >
            创建并移入
          </Button>
          <Button type="button" variant="ghost" size="sm" onClick={() => setShowNew(false)}>
            取消
          </Button>
        </div>
      )}
      {error ? <p className="w-full text-xs text-destructive">{error}</p> : null}
    </div>
  );
}
