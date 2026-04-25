'use client';

import { useState, useTransition } from 'react';
import { updateAttachments } from '@/actions/profile';
import {
  ATTACHMENT_KINDS,
  ATTACHMENT_KIND_LABEL,
  type Attachment,
} from '@/lib/profile-attachments';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';

export function AttachmentsForm({ initial }: { initial: Attachment[] }) {
  const [items, setItems] = useState<Attachment[]>(initial);
  const [draft, setDraft] = useState<Attachment>({ kind: 'video', url: '', label: '' });
  const [pending, startTransition] = useTransition();
  const [msg, setMsg] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  function add() {
    if (!draft.url.trim()) return;
    setMsg(null);
    const next = [...items, draft];
    setItems(next);
    setDraft({ kind: draft.kind, url: '', label: '' });
    persist(next);
  }

  function remove(i: number) {
    const next = items.filter((_, idx) => idx !== i);
    setItems(next);
    persist(next);
  }

  function persist(next: Attachment[]) {
    startTransition(async () => {
      const r = await updateAttachments({ attachments: next });
      setMsg(
        r.ok
          ? { kind: 'ok', text: '已保存' }
          : { kind: 'err', text: r.error },
      );
    });
  }

  return (
    <div className="mt-4 space-y-3 rounded-xl border border-foreground/10 p-4">
      {items.length > 0 && (
        <ul className="space-y-2">
          {items.map((a, i) => (
            <li
              key={i}
              className="flex items-center gap-3 rounded-md border border-foreground/10 px-3 py-2"
            >
              <Badge variant="info">{ATTACHMENT_KIND_LABEL[a.kind]}</Badge>
              <a
                href={a.url}
                target="_blank"
                rel="noreferrer"
                className="min-w-0 flex-1 truncate text-sm text-foreground/80 hover:text-foreground"
              >
                {a.label || a.url}
              </a>
              <button
                type="button"
                onClick={() => remove(i)}
                className="shrink-0 text-xs text-foreground/40 hover:text-red-500"
              >
                删除
              </button>
            </li>
          ))}
        </ul>
      )}

      <div className="grid gap-2 md:grid-cols-[140px_1fr_180px_auto]">
        <Select
          value={draft.kind}
          onChange={(e) =>
            setDraft({ ...draft, kind: e.target.value as Attachment['kind'] })
          }
        >
          {ATTACHMENT_KINDS.map((k) => (
            <option key={k} value={k}>
              {ATTACHMENT_KIND_LABEL[k]}
            </option>
          ))}
        </Select>
        <Input
          type="url"
          placeholder="https://..."
          value={draft.url}
          onChange={(e) => setDraft({ ...draft, url: e.target.value })}
        />
        <Input
          placeholder="备注（可选）"
          value={draft.label ?? ''}
          onChange={(e) => setDraft({ ...draft, label: e.target.value })}
        />
        <Button size="sm" onClick={add} loading={pending} disabled={!draft.url.trim()}>
          + 添加
        </Button>
      </div>

      {msg && (
        <p
          className={
            msg.kind === 'ok' ? 'text-xs text-emerald-600' : 'text-xs text-red-600'
          }
        >
          {msg.text}
        </p>
      )}
      <p className="text-xs text-foreground/40">
        视频、Figma 原型、个人作品集、GitHub 主页等都可以挂在这里。生成作品集网页时会自动展示。
      </p>
    </div>
  );
}
