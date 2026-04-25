'use client';

import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import { createManualJob, scrapeJobUrl, type ManualJobInput } from '@/actions/jobs';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';
import { Card, CardDescription, CardTitle } from '@/components/ui/card';

type Mode = 'paste' | 'url';

const EMPTY: ManualJobInput = {
  title: '',
  company: '',
  city: '',
  salary_text: '',
  jd_text: '',
};

export function PasteJobForm() {
  const router = useRouter();
  const [mode, setMode] = useState<Mode>('paste');
  const [form, setForm] = useState<ManualJobInput>(EMPTY);
  const [url, setUrl] = useState('');
  const [showMeta, setShowMeta] = useState(false);
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function patch(p: Partial<ManualJobInput>) {
    setForm((f) => ({ ...f, ...p }));
  }

  function submitPaste() {
    setError(null);
    startTransition(async () => {
      const r = await createManualJob(form);
      if (!r.ok) setError(r.error);
      else router.push(`/jobs/${r.data.jobId}`);
    });
  }

  function submitUrl() {
    setError(null);
    startTransition(async () => {
      const r = await scrapeJobUrl(url);
      if (!r.ok) setError(r.error);
      else router.push(`/jobs/${r.data.jobId}`);
    });
  }

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-2 rounded-lg bg-foreground/5 p-1">
        <ModeButton active={mode === 'paste'} onClick={() => setMode('paste')}>
          粘贴 JD 文本
        </ModeButton>
        <ModeButton active={mode === 'url'} onClick={() => setMode('url')}>
          粘贴 BOSS URL
        </ModeButton>
      </div>

      {mode === 'paste' ? (
        <div className="space-y-4 rounded-xl border border-foreground/10 p-5">
          <p className="text-sm text-foreground/65">
            PRD 5.1：只需粘贴 <strong className="text-foreground/85">JD 全文</strong>
            ；公司、城市、薪资等可稍后在 ResumeVibe 首页简历表点击「补充 / 核对」到岗位页完善。
          </p>
          <Field label="JD 全文（必填）">
            <Textarea
              rows={14}
              value={form.jd_text}
              onChange={(e) => patch({ jd_text: e.target.value })}
              placeholder="整段复制岗位描述即可。系统会从文中尽量推断公司与职位名。"
            />
            <p className="mt-1 text-xs text-foreground/40">
              当前 {form.jd_text.length} 字 · 至少 50 字
            </p>
          </Field>

          <button
            type="button"
            className="text-sm text-foreground/55 underline-offset-2 hover:text-foreground hover:underline"
            onClick={() => setShowMeta((v) => !v)}
          >
            {showMeta ? '收起' : '可选：手动填写岗位名、公司、城市、薪资'}
          </button>

          {showMeta ? (
            <div className="grid gap-3 md:grid-cols-2">
              <Field label="岗位名">
                <Input
                  value={form.title}
                  onChange={(e) => patch({ title: e.target.value })}
                  placeholder="例：高级前端工程师"
                />
              </Field>
              <Field label="公司">
                <Input
                  value={form.company}
                  onChange={(e) => patch({ company: e.target.value })}
                  placeholder="例：字节跳动"
                />
              </Field>
              <Field label="城市">
                <Input
                  value={form.city ?? ''}
                  onChange={(e) => patch({ city: e.target.value })}
                  placeholder="如：杭州"
                />
              </Field>
              <Field label="薪资">
                <Input
                  value={form.salary_text ?? ''}
                  onChange={(e) => patch({ salary_text: e.target.value })}
                  placeholder="如：30-50K·15薪"
                />
              </Field>
            </div>
          ) : null}

          {error && <p className="rounded-md bg-red-500/10 p-3 text-sm text-red-600">{error}</p>}
          <div className="flex justify-end">
            <Button onClick={submitPaste} loading={pending} disabled={form.jd_text.trim().length < 50}>
              保存并查看
            </Button>
          </div>
        </div>
      ) : (
        <div className="space-y-3 rounded-xl border border-foreground/10 p-5">
          <Field label="BOSS 直聘岗位 URL">
            <Input
              type="url"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder="https://www.zhipin.com/job_detail/xxxxxxx.html"
            />
          </Field>
          {error && (
            <Card className="border-amber-500/40 bg-amber-500/5">
              <CardTitle className="text-sm">{error}</CardTitle>
              <CardDescription>
                先用「粘贴 JD 文本」入口体验产品。抓取服务上线后，URL 模式会立刻可用。
              </CardDescription>
            </Card>
          )}
          <div className="flex justify-end">
            <Button onClick={submitUrl} loading={pending} disabled={!url.trim()}>
              抓取
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

function ModeButton({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={
        active
          ? 'rounded-md bg-background px-3 py-2 text-sm font-medium shadow-sm'
          : 'rounded-md px-3 py-2 text-sm text-foreground/60 hover:text-foreground'
      }
    >
      {children}
    </button>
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
