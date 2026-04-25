'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { addJobToApplyShortlist, removeJobFromApplyShortlist } from '@/actions/savedApplyJobs';
import { Button } from '@/components/ui/button';

export function ShortlistJobButton({
  jobId,
  initiallySaved,
  compact,
  /** 待投列表反选后用于立刻更新父级列表等（在 router.refresh 之前调用） */
  onToggled,
}: {
  jobId: string;
  initiallySaved: boolean;
  compact?: boolean;
  onToggled?: (nextSaved: boolean) => void;
}) {
  const router = useRouter();
  const [saved, setSaved] = useState(initiallySaved);
  const [pending, setPending] = useState(false);
  const [errMsg, setErrMsg] = useState<string | null>(null);

  useEffect(() => {
    setSaved(initiallySaved);
    setErrMsg(null);
  }, [initiallySaved, jobId]);

  function toggle() {
    setErrMsg(null);
    setPending(true);
    void (async () => {
      try {
        const r = saved
          ? await removeJobFromApplyShortlist(jobId)
          : await addJobToApplyShortlist(jobId);
        if (!r.ok) {
          setErrMsg(r.error);
          return;
        }
        const next = !saved;
        setSaved(next);
        onToggled?.(next);
        await router.refresh();
      } finally {
        setPending(false);
      }
    })();
  }

  return (
    <div className="flex flex-col items-center gap-1">
      <Button
        type="button"
        variant={saved ? 'secondary' : 'primary'}
        size={compact ? 'sm' : 'md'}
        className={compact ? 'whitespace-nowrap px-2 text-xs' : 'whitespace-nowrap'}
        loading={pending}
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          toggle();
        }}
      >
        {saved ? '已加入' : '加入待投'}
      </Button>
      {errMsg ? (
        <p className="max-w-[7.5rem] text-center text-[10px] leading-tight text-red-500" title={errMsg}>
          {errMsg.length > 42 ? `${errMsg.slice(0, 40)}…` : errMsg}
        </p>
      ) : null}
    </div>
  );
}
