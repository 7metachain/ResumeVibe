'use client';

import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import Link from 'next/link';
import { saveIntent, type IntentInput } from '@/actions/intent';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';

const TOLERANCE_OPTIONS: { value: IntentInput['cross_tolerance']; label: string; hint: string }[] = [
  { value: 'low', label: '只做老本行', hint: '只看高匹配的岗位' },
  { value: 'medium', label: '愿意尝试相邻岗位', hint: '推荐相邻岗位与延伸方向' },
  { value: 'high', label: '愿意大跨界', hint: '不限方向，看潜力机会' },
];

export function IntentForm({ initial }: { initial: IntentInput }) {
  const router = useRouter();
  const [form, setForm] = useState<IntentInput>(initial);
  const [pending, startTransition] = useTransition();
  const [msg, setMsg] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  function patch(p: Partial<IntentInput>) {
    setForm((f) => ({ ...f, ...p }));
  }

  function submit() {
    setMsg(null);
    startTransition(async () => {
      const r = await saveIntent(form);
      if (!r.ok) {
        setMsg({ kind: 'err', text: r.error });
        return;
      }
      router.push('/onboarding/recommendations');
      router.refresh();
    });
  }

  return (
    <div className="space-y-8">
      <div className="space-y-4 rounded-xl border border-foreground/10 p-5">
        <div className="grid gap-4 md:grid-cols-2">
          <Field label="目标岗位（逗号分隔，最多 10 个）">
            <Input
              value={form.target_roles.join(', ')}
              onChange={(e) =>
                patch({
                  target_roles: e.target.value
                    .split(',')
                    .map((s) => s.trim())
                    .filter(Boolean)
                    .slice(0, 10),
                })
              }
              placeholder="如：前端工程师, 全栈工程师"
            />
          </Field>
          <Field label="目标城市（逗号分隔）">
            <Input
              value={form.target_cities.join(', ')}
              onChange={(e) =>
                patch({
                  target_cities: e.target.value
                    .split(',')
                    .map((s) => s.trim())
                    .filter(Boolean)
                    .slice(0, 10),
                })
              }
              placeholder="如：杭州, 上海, 远程"
            />
          </Field>
          <Field label="期望月薪下限（K）">
            <Input
              type="number"
              value={form.salary_min ?? ''}
              onChange={(e) => patch({ salary_min: parseSalary(e.target.value) })}
              placeholder="20"
            />
          </Field>
          <Field label="期望月薪上限（K）">
            <Input
              type="number"
              value={form.salary_max ?? ''}
              onChange={(e) => patch({ salary_max: parseSalary(e.target.value) })}
              placeholder="35"
            />
          </Field>
        </div>

        <Field label="转行容忍度">
          <div className="grid gap-2 md:grid-cols-3">
            {TOLERANCE_OPTIONS.map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => patch({ cross_tolerance: opt.value })}
                className={
                  form.cross_tolerance === opt.value
                    ? 'rounded-lg border border-foreground bg-foreground/5 p-3 text-left'
                    : 'rounded-lg border border-foreground/15 p-3 text-left hover:border-foreground/40'
                }
              >
                <div className="text-sm font-medium">{opt.label}</div>
                <div className="mt-1 text-xs text-foreground/60">{opt.hint}</div>
              </button>
            ))}
          </div>
        </Field>

        <Field label="补充说明（可选）">
          <Textarea
            rows={3}
            value={form.notes ?? ''}
            onChange={(e) => patch({ notes: e.target.value })}
            placeholder="如：偏好外企 / 不接受 996 / 想做 AI 应用方向…"
          />
        </Field>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-foreground/10 pt-4">
          {msg ? (
            <span
              className={
                msg.kind === 'ok' ? 'text-sm text-emerald-600' : 'text-sm text-red-600'
              }
            >
              {msg.text}
            </span>
          ) : (
            <p className="text-xs text-foreground/50">
              保存后将进入<strong className="text-foreground/80">推荐岗位</strong>一步，可批量加入待投；也可跳过并去岗位市场。
            </p>
          )}
          <Button onClick={submit} loading={pending}>
            保存并继续
          </Button>
        </div>
      </div>

      <p className="text-center text-sm text-foreground/50">
        引导未完成时也可从顶部导航进入{' '}
        <Link href="/jobs" className="text-foreground underline underline-offset-2">
          岗位市场
        </Link>
        。
      </p>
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

function parseSalary(v: string): number | null {
  if (!v.trim()) return null;
  const n = Number(v);
  return Number.isFinite(n) && n >= 0 ? Math.round(n) : null;
}
