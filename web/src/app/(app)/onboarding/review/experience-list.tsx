'use client';

import { useState, useTransition } from 'react';
import { upsertExperience, deleteExperience, type ExperienceInput } from '@/actions/experience';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';

interface Item extends ExperienceInput {
  id?: string;
}

const EMPTY: Item = {
  title: '',
  company: '',
  start_date: '',
  end_date: '',
  bullets: [],
};

export function ExperienceList({ initial }: { initial: Item[] }) {
  const [items, setItems] = useState<Item[]>(initial);
  const [adding, setAdding] = useState(false);

  function patch(idx: number, partial: Partial<Item>) {
    setItems((arr) => arr.map((it, i) => (i === idx ? { ...it, ...partial } : it)));
  }

  async function handleSave(idx: number) {
    const result = await upsertExperience(items[idx]);
    if (result.ok && !items[idx].id) {
      patch(idx, { id: result.data.id });
    }
    return result;
  }

  async function handleDelete(idx: number) {
    const it = items[idx];
    if (it.id) {
      const r = await deleteExperience(it.id);
      if (!r.ok) return r;
    }
    setItems((arr) => arr.filter((_, i) => i !== idx));
    return { ok: true as const };
  }

  return (
    <div className="mt-4 space-y-3">
      {items.map((it, i) => (
        <ExperienceCard
          key={it.id ?? `new-${i}`}
          value={it}
          onChange={(p) => patch(i, p)}
          onSave={() => handleSave(i)}
          onDelete={() => handleDelete(i)}
        />
      ))}
      {items.length === 0 && !adding && (
        <p className="rounded-md border border-dashed border-foreground/20 px-4 py-6 text-center text-sm text-foreground/50">
          还没有工作经历
        </p>
      )}
      {adding ? (
        <ExperienceCard
          value={EMPTY}
          isNew
          onChange={() => {}}
          onSave={async () => ({ ok: false as const, error: '内部错误' })}
          onDelete={async () => ({ ok: true as const })}
          onCancel={() => setAdding(false)}
          onCreate={async (val) => {
            const r = await upsertExperience(val);
            if (r.ok) {
              setItems((arr) => [...arr, { ...val, id: r.data.id }]);
              setAdding(false);
            }
            return r;
          }}
        />
      ) : (
        <Button variant="secondary" size="sm" onClick={() => setAdding(true)}>
          + 添加经历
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

function ExperienceCard({ value, isNew, onChange, onSave, onDelete, onCancel, onCreate }: CardProps) {
  const [pending, startTransition] = useTransition();
  const [msg, setMsg] = useState<string | null>(null);
  const [draft, setDraft] = useState<Item>(value);

  const item = isNew ? draft : value;
  const updateField = (p: Partial<Item>) => (isNew ? setDraft({ ...draft, ...p }) : onChange(p));

  function handlePrimary() {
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
        <Field label="职位">
          <Input value={item.title} onChange={(e) => updateField({ title: e.target.value })} />
        </Field>
        <Field label="公司">
          <Input value={item.company} onChange={(e) => updateField({ company: e.target.value })} />
        </Field>
        <Field label="开始（YYYY-MM）">
          <Input
            value={item.start_date ?? ''}
            onChange={(e) => updateField({ start_date: e.target.value })}
            placeholder="2023-03"
          />
        </Field>
        <Field label="结束（留空=至今）">
          <Input
            value={item.end_date ?? ''}
            onChange={(e) => updateField({ end_date: e.target.value })}
            placeholder="2025-06"
          />
        </Field>
      </div>
      <Field label="工作要点（每行一条）">
        <Textarea
          rows={4}
          value={(item.bullets ?? []).join('\n')}
          onChange={(e) =>
            updateField({
              bullets: e.target.value.split('\n').map((s) => s.trim()).filter(Boolean),
            })
          }
          placeholder="主导设计了 X 系统，将 Y 指标提升 Z%"
        />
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
          <Button size="sm" onClick={handlePrimary} loading={pending}>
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
