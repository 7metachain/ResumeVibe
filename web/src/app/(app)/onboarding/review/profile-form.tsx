'use client';

import { useState, useTransition } from 'react';
import { updateProfile } from '@/actions/profile';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';

interface Initial {
  name: string;
  headline: string;
  phone: string;
  links: { type: string; url: string }[];
}

export function ProfileForm({ initial }: { initial: Initial }) {
  const [name, setName] = useState(initial.name);
  const [headline, setHeadline] = useState(initial.headline);
  const [phone, setPhone] = useState(initial.phone);
  const [pending, startTransition] = useTransition();
  const [msg, setMsg] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  function save() {
    setMsg(null);
    startTransition(async () => {
      const r = await updateProfile({
        name: name || null,
        headline: headline || null,
        phone: phone || null,
        links: initial.links,
      });
      setMsg(
        r.ok
          ? { kind: 'ok', text: '已保存' }
          : { kind: 'err', text: r.error },
      );
    });
  }

  return (
    <div className="mt-4 space-y-3 rounded-xl border border-foreground/10 p-4">
      <div className="grid gap-3 md:grid-cols-2">
        <Field label="姓名">
          <Input value={name} onChange={(e) => setName(e.target.value)} />
        </Field>
        <Field label="手机">
          <Input value={phone} onChange={(e) => setPhone(e.target.value)} />
        </Field>
      </div>
      <Field label="一句话定位">
        <Input
          value={headline}
          onChange={(e) => setHeadline(e.target.value)}
          placeholder="例：3 年 SaaS 后端，主导过百万级订单系统"
        />
      </Field>
      <div className="flex items-center justify-between pt-1">
        <p className="text-xs text-foreground/50">
          邮箱来自登录账号，不可修改。链接（GitHub / 个人站）暂未在校对页开放编辑。
        </p>
        <div className="flex items-center gap-3">
          {msg && (
            <span
              className={
                msg.kind === 'ok' ? 'text-sm text-emerald-600' : 'text-sm text-red-600'
              }
            >
              {msg.text}
            </span>
          )}
          <Button size="sm" onClick={save} loading={pending}>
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
