'use client';

import Link from 'next/link';
import type { ReactNode } from 'react';
import { ShortlistJobButton } from './shortlist-job-button';

export function JobRowWithShortlist({
  jobId,
  href,
  initiallySaved,
  onShortlistToggled,
  children,
}: {
  jobId: string;
  href: string;
  initiallySaved: boolean;
  onShortlistToggled?: (nextSaved: boolean) => void;
  children: ReactNode;
}) {
  return (
    <div className="flex rounded-xl border border-foreground/10 transition-colors hover:border-foreground/30 hover:bg-foreground/[0.02]">
      <Link href={href} className="min-w-0 flex-1 p-4">
        {children}
      </Link>
      <div className="flex w-[88px] shrink-0 flex-col items-center justify-center gap-1 border-l border-foreground/10 px-2 py-3">
        <ShortlistJobButton
          jobId={jobId}
          initiallySaved={initiallySaved}
          compact
          onToggled={onShortlistToggled}
        />
      </div>
    </div>
  );
}
