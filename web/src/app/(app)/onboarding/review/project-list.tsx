'use client';

import { useState, useTransition } from 'react';
import { upsertProject, deleteProject, type ProjectInput } from '@/actions/project';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';

interface Item extends ProjectInput {
  id?: string;
}

const EMPTY: Item = {
  title: '',
  summary: '',
  role: '',
  tech: [],
  links: [],
};

export function ProjectList({ initial }: { initial: Item[] }) {
  const [items, setItems] = useState<Item[]>(initial);
  const [adding, setAdding] = useState(false);

  function patch(idx: number, partial: Partial<Item>) {
    setItems((arr) => arr.map((it, i) => (i === idx ? { ...it, ...partial } : it)));
  }

  return (
    <div className="mt-4 space-y-3">
      {items.map((it, i) => (
        <ProjectCard
          key={it.id ?? `new-${i}`}
          value={it}
          onChange={(p) => patch(i, p)}
          onSave={() => upsertProject(items[i])}
          onDelete={async () => {
            if (it.id) {
              const r = await deleteProject(it.id);
              if (!r.ok) return r;
            }
            setItems((arr) => arr.filter((_, j) => j !== i));
            return { ok: true as const };
          }}
        />
      ))}
      {items.length === 0 && !adding && (
        <p className="rounded-md border border-dashed border-foreground/20 px-4 py-6 text-center text-sm text-foreground/50">
          还没有项目作品
        </p>
      )}
      {adding ? (
        <ProjectCard
          value={EMPTY}
          isNew
          onChange={() => {}}
          onSave={async () => ({ ok: false as const, error: 'noop' })}
          onDelete={async () => ({ ok: true as const })}
          onCancel={() => setAdding(false)}
          onCreate={async (val) => {
            const r = await upsertProject(val);
            if (r.ok) {
              setItems((arr) => [...arr, { ...val, id: r.data.id }]);
              setAdding(false);
            }
            return r;
          }}
        />
      ) : (
        <Button variant="secondary" size="sm" onClick={() => setAdding(true)}>
          + 添加项目
        </Button>
      )}
    </div>
  );
}

interface CardProps {
  value: Item;
  isNew?: boolean;
  onChange: (partial: Partial<Item>) => void;
  onSave: () => Promise<{ ok: true; data: { id: string } } | { ok: false; error: string }>;
  onDelete: () => Promise<{ ok: true } | { ok: false; error: string }>;
  onCancel?: () => void;
  onCreate?: (val: Item) => Promise<{ ok: true; data: { id: string } } | { ok: false; error: string }>;
}

function ProjectCard({ value, isNew, onChange, onSave, onDelete, onCancel, onCreate }: CardProps) {
  const [pending, startTransition] = useTransition();
  const [msg, setMsg] = useState<string | null>(null);
  const [draft, setDraft] = useState<Item>(value);

  const item = isNew ? draft : value;
  const updateField = (p: Partial<Item>) => (isNew ? setDraft({ ...draft, ...p }) : onChange(p));

  function handleSave() {
    setMsg(null);
    startTransition(async () => {
      const r = isNew && onCreate ? await onCreate(draft) : await onSave();
      setMsg(r.ok ? '已保存' : r.error);
    });
  }

  function handleDelete() {
    setMsg(null);
    startTransition(async () => {
      const r = await onDelete();
      if (!r.ok) setMsg(r.error);
    });
  }

  return (
    <div className="rounded-xl border border-foreground/10 p-4 space-y-3">
      <div className="grid gap-3 md:grid-cols-2">
        <Field label="项目名">
          <Input value={item.title} onChange={(e) => updateField({ title: e.target.value })} />
        </Field>
        <Field label="角色">
          <Input
            value={item.role ?? ''}
            onChange={(e) => updateField({ role: e.target.value })}
            placeholder="如：技术负责人"
          />
        </Field>
      </div>
      <Field label="一句话概述">
        <Textarea
          rows={2}
          value={item.summary ?? ''}
          onChange={(e) => updateField({ summary: e.target.value })}
          placeholder="做了什么、解决了什么问题"
        />
      </Field>
      <Field label="技术栈（逗号分隔）">
        <Input
          value={(item.tech ?? []).join(', ')}
          onChange={(e) =>
            updateField({
              tech: e.target.value
                .split(',')
                .map((s) => s.trim())
                .filter(Boolean),
            })
          }
        />
        {(item.tech ?? []).length > 0 && (
          <div className="flex flex-wrap gap-1 pt-1">
            {(item.tech ?? []).map((t) => (
              <Badge key={t}>{t}</Badge>
            ))}
          </div>
        )}
      </Field>
      <div className="flex items-center justify-between">
        {msg ? (
          <span
            className={
              msg === '已保存' ? 'text-sm text-emerald-600' : 'text-sm text-red-600'
            }
          >
            {msg}
          </span>
        ) : (
          <span />
        )}
        <div className="flex gap-2">
          {isNew && onCancel && (
            <Button variant="ghost" size="sm" onClick={onCancel} disabled={pending}>
              取消
            </Button>
          )}
          {!isNew && (
            <Button variant="ghost" size="sm" onClick={handleDelete} disabled={pending}>
              删除
            </Button>
          )}
          <Button size="sm" onClick={handleSave} loading={pending}>
            保存
          </Button>
        </div>
      </div>
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1.5">
      <Label>{label}</Label>
      {children}
    </div>
  );
}
