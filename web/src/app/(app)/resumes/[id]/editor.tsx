'use client';

import { useState, useTransition } from 'react';
import { saveResumeEdits } from '@/actions/resume';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Spinner } from '@/components/ui/spinner';
import type { ResumeContent } from '@/types/database';

interface Props {
  resumeId: string;
  content: ResumeContent;
}

export function ResumeEditor({ resumeId, content }: Props) {
  // We mirror the LLM output into local state so the user can edit inline.
  // On save we send a flat { bulletId -> newText } map; the server diffs it
  // against persisted state and updates user_overrides accordingly.
  const [headline, setHeadline] = useState(content.headline);
  const [bulletTexts, setBulletTexts] = useState<Record<string, string>>(() => {
    const m: Record<string, string> = {};
    for (const s of content.sections ?? []) {
      for (const b of s.bullets ?? []) m[b.id] = b.text;
    }
    return m;
  });
  const [pending, startTransition] = useTransition();
  const [msg, setMsg] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  function setBullet(id: string, text: string) {
    setBulletTexts((m) => ({ ...m, [id]: text }));
  }

  function save() {
    setMsg(null);
    startTransition(async () => {
      const r = await saveResumeEdits({ resumeId, edits: bulletTexts, headline });
      setMsg(r.ok ? { kind: 'ok', text: '已保存' } : { kind: 'err', text: r.error });
    });
  }

  return (
    <div className="space-y-6">
      <div className="space-y-1.5">
        <Label>定位语</Label>
        <Input value={headline} onChange={(e) => setHeadline(e.target.value)} />
      </div>

      {(content.sections ?? []).map((section, i) => (
        <div key={i} className="rounded-xl border border-foreground/10 p-5">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-foreground/60">
            {SECTION_LABEL[section.type] ?? section.type}
          </h2>
          {section.title && (
            <p className="mt-1 text-base font-medium">{section.title}</p>
          )}
          <ul className="mt-3 space-y-2">
            {section.bullets.map((b) => (
              <li key={b.id} className="flex gap-2">
                <span className="pt-2 text-foreground/40">·</span>
                <Textarea
                  rows={2}
                  value={bulletTexts[b.id] ?? ''}
                  onChange={(e) => setBullet(b.id, e.target.value)}
                />
              </li>
            ))}
          </ul>
          <p className="mt-2 text-xs text-foreground/40">
            清空 bullet 即从简历删除。AI 段级重生功能下个版本上线。
          </p>
        </div>
      ))}

      <div className="sticky bottom-4 z-10 flex items-center justify-between gap-3 rounded-lg border border-foreground/10 bg-background/95 p-3 backdrop-blur">
        {msg ? (
          <span
            className={msg.kind === 'ok' ? 'text-sm text-emerald-600' : 'text-sm text-red-600'}
          >
            {msg.text}
          </span>
        ) : (
          <span className="text-xs text-foreground/50">改完后保存，再下载 PDF / 投递</span>
        )}
        <div className="flex gap-2">
          {pending && <Spinner />}
          <Button onClick={save} loading={pending}>
            保存修改
          </Button>
        </div>
      </div>
    </div>
  );
}

const SECTION_LABEL: Record<string, string> = {
  experience: '工作经历',
  project: '项目经历',
  skill: '技能',
  education: '教育',
};
