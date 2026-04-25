'use client';

import { useRouter } from 'next/navigation';
import { useCallback, useMemo, useId, useState, useTransition } from 'react';
import {
  createHomePlannerEntry,
  deleteHomePlannerEntry,
  listHomePlannerEntriesInRange,
  type HomePlannerEntryRow,
} from '@/actions/homePlanner';
import { Button } from '@/components/ui/button';
import { Card, CardDescription, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { cn } from '@/lib/utils/cn';
import { calendarDayLabels } from '@/lib/calendar-day-labels';

export type HomePlannerRecentResume = {
  id: string;
  created_at: string;
  headline: string;
  job_title: string | null;
  job_company: string | null;
};

function pad2(n: number) {
  return String(n).padStart(2, '0');
}

function monthBounds(y: number, m: number) {
  const from = `${y}-${pad2(m)}-01`;
  const last = new Date(y, m, 0).getDate();
  const to = `${y}-${pad2(m)}-${pad2(last)}`;
  return { from, to };
}

function weekdayMon0(d: Date) {
  return (d.getDay() + 6) % 7;
}

export function HomePlannerCalendar(props: {
  initialYear: number;
  initialMonth: number;
  initialEntries: HomePlannerEntryRow[];
  /** 已投递公司名，用于公司备忘输入框 datalist + 搜索 */
  appliedCompanyNames?: string[];
  /** 最近生成的简历，可一键记入当日待办 */
  recentGenerations?: HomePlannerRecentResume[];
}) {
  const appliedCompanyNames = props.appliedCompanyNames ?? [];
  const recentGenerations = props.recentGenerations ?? [];
  const companyDatalistId = useId().replace(/:/g, '');
  const router = useRouter();
  const [y, setY] = useState(props.initialYear);
  const [m, setM] = useState(props.initialMonth);
  const [entries, setEntries] = useState<HomePlannerEntryRow[]>(props.initialEntries);
  const [selected, setSelected] = useState<string | null>(null);
  const [kind, setKind] = useState<'todo' | 'company_status'>('todo');
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [company, setCompany] = useState('');
  const [formErr, setFormErr] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const [loadPending, startLoad] = useTransition();

  const byDate = useMemo(() => {
    const map = new Map<string, HomePlannerEntryRow[]>();
    for (const e of entries) {
      const d = e.entry_date.slice(0, 10);
      const arr = map.get(d) ?? [];
      arr.push(e);
      map.set(d, arr);
    }
    return map;
  }, [entries]);

  const loadMonth = useCallback(
    (ny: number, nm: number) => {
      const { from, to } = monthBounds(ny, nm);
      startLoad(async () => {
        const r = await listHomePlannerEntriesInRange({ from, to });
        if (r.ok) setEntries(r.data);
      });
    },
    [],
  );

  const goPrev = () => {
    const nm = m === 1 ? 12 : m - 1;
    const ny = m === 1 ? y - 1 : y;
    setY(ny);
    setM(nm);
    setSelected(null);
    loadMonth(ny, nm);
  };

  const goNext = () => {
    const nm = m === 12 ? 1 : m + 1;
    const ny = m === 12 ? y + 1 : y;
    setY(ny);
    setM(nm);
    setSelected(null);
    loadMonth(ny, nm);
  };

  const first = new Date(y, m - 1, 1);
  const lead = weekdayMon0(first);
  const daysInMonth = new Date(y, m, 0).getDate();
  const cells: (number | null)[] = [];
  for (let i = 0; i < lead; i++) cells.push(null);
  for (let d = 1; d <= daysInMonth; d++) cells.push(d);
  while (cells.length % 7 !== 0) cells.push(null);
  while (cells.length < 42) cells.push(null);

  const isoDay = (d: number) => `${y}-${pad2(m)}-${pad2(d)}`;

  const submit = () => {
    if (!selected) return;
    setFormErr(null);
    startTransition(async () => {
      const r = await createHomePlannerEntry({
        entry_date: selected,
        kind,
        title: title.trim(),
        body: body.trim() || null,
        display_company: kind === 'company_status' ? company.trim() || null : null,
      });
      if (!r.ok) {
        setFormErr(r.error);
        return;
      }
      setTitle('');
      setBody('');
      setCompany('');
      setKind('todo');
      loadMonth(y, m);
      router.refresh();
    });
  };

  const remove = (id: string) => {
    startTransition(async () => {
      const r = await deleteHomePlannerEntry({ id });
      if (!r.ok) {
        setFormErr(r.error);
        return;
      }
      loadMonth(y, m);
      router.refresh();
    });
  };

  const addTodoFromResume = (row: HomePlannerRecentResume) => {
    if (!selected) {
      setFormErr('请先在上方的日历里选择一天');
      return;
    }
    setFormErr(null);
    const sub = [row.job_title, row.job_company].filter(Boolean).join(' · ');
    startTransition(async () => {
      const r = await createHomePlannerEntry({
        entry_date: selected,
        kind: 'todo',
        title: `简历：${row.headline || row.job_title || '未命名'}`,
        body: sub || null,
      });
      if (!r.ok) {
        setFormErr(r.error);
        return;
      }
      loadMonth(y, m);
      router.refresh();
    });
  };

  const selectedList = selected ? byDate.get(selected) ?? [] : [];

  return (
    <Card className="border-foreground/10 p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <CardTitle className="text-base">求职日历</CardTitle>
          <CardDescription className="mt-1 text-xs">
            格内小字为<strong className="text-foreground/70">节假日 / 节气</strong>（仅供参考）。点选某日可写待办、公司备忘，或把
            <strong className="text-foreground/70">最近生成的简历</strong>记入当日待办。
          </CardDescription>
        </div>
        <div className="flex items-center gap-2">
          <Button type="button" variant="secondary" size="sm" onClick={goPrev}>
            上月
          </Button>
          <span className="min-w-[8rem] text-center text-sm font-medium">
            {y} 年 {m} 月
          </span>
          <Button type="button" variant="secondary" size="sm" onClick={goNext}>
            下月
          </Button>
        </div>
      </div>

      <div className="mt-4 grid grid-cols-7 gap-1 text-center text-xs text-foreground/50">
        {['一', '二', '三', '四', '五', '六', '日'].map((w) => (
          <div key={w} className="py-1 font-medium">
            {w}
          </div>
        ))}
        {cells.map((d, i) => {
          if (d == null) return <div key={`e-${i}`} className="min-h-[4.25rem]" />;
          const key = isoDay(d);
          const list = byDate.get(key) ?? [];
          const isSel = selected === key;
          const labels = calendarDayLabels(y, m, d);
          return (
            <button
              key={key}
              type="button"
              onClick={() => {
                setSelected(key);
                setFormErr(null);
              }}
              className={cn(
                'flex min-h-[4.25rem] flex-col items-center rounded-lg border px-0.5 py-1 text-sm transition-colors',
                isSel
                  ? 'border-primary bg-primary/10 text-foreground'
                  : 'border-transparent hover:border-foreground/15 hover:bg-foreground/[0.04]',
              )}
            >
              <span className="font-medium">{d}</span>
              {labels.length > 0 && (
                <span className="mt-0.5 line-clamp-2 w-full px-0.5 text-[9px] leading-tight text-foreground/45">
                  {labels.join(' · ')}
                </span>
              )}
              {list.length > 0 && (
                <span className="mt-auto flex gap-0.5 pt-0.5">
                  {list.slice(0, 3).map((e) => (
                    <span
                      key={e.id}
                      className={cn(
                        'h-1.5 w-1.5 rounded-full',
                        e.kind === 'todo' ? 'bg-foreground/40' : 'bg-amber-500',
                      )}
                      title={e.title}
                    />
                  ))}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {loadPending && (
        <p className="mt-3 text-xs text-foreground/45">正在加载该月记录…</p>
      )}

      {selected && (
        <div className="mt-6 space-y-4 border-t border-foreground/10 pt-5">
          <p className="text-sm font-medium">
            {selected} 的记录
            <button
              type="button"
              className="ml-2 text-xs text-foreground/45 hover:text-foreground"
              onClick={() => setSelected(null)}
            >
              关闭
            </button>
          </p>

          {selectedList.length > 0 && (
            <ul className="space-y-2">
              {selectedList.map((e) => (
                <li
                  key={e.id}
                  className="flex items-start justify-between gap-2 rounded-lg border border-foreground/10 bg-foreground/[0.02] px-3 py-2 text-sm"
                >
                  <div className="min-w-0">
                    <span className="text-xs text-foreground/45">
                      {e.kind === 'todo' ? '待办' : `公司 · ${e.display_company ?? ''}`}
                    </span>
                    <p className="font-medium text-foreground">{e.title}</p>
                    {e.body ? <p className="mt-1 text-xs text-foreground/60">{e.body}</p> : null}
                  </div>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="shrink-0 text-red-600 hover:text-red-700"
                    disabled={pending}
                    onClick={() => remove(e.id)}
                  >
                    删除
                  </Button>
                </li>
              ))}
            </ul>
          )}

          {recentGenerations.length > 0 && (
            <div className="rounded-lg border border-foreground/10 bg-foreground/[0.02] p-4">
              <p className="text-xs font-medium text-foreground/55">从最近生成记入待办</p>
              <ul className="mt-2 space-y-2">
                {recentGenerations.map((row) => (
                  <li
                    key={row.id}
                    className="flex flex-wrap items-center justify-between gap-2 text-sm"
                  >
                    <span className="min-w-0 truncate text-foreground/80">
                      {row.headline || row.job_title || '简历'}
                      {row.job_company ? (
                        <span className="text-foreground/45"> · {row.job_company}</span>
                      ) : null}
                    </span>
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      disabled={pending}
                      onClick={() => addTodoFromResume(row)}
                    >
                      记入该日待办
                    </Button>
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div className="space-y-3 rounded-lg border border-dashed border-foreground/15 p-4">
            <p className="text-xs font-medium text-foreground/55">追加一条</p>
            <div className="flex flex-wrap gap-4 text-sm">
              <label className="flex cursor-pointer items-center gap-2">
                <input
                  type="radio"
                  name="planner-kind"
                  checked={kind === 'todo'}
                  onChange={() => setKind('todo')}
                />
                待办
              </label>
              <label className="flex cursor-pointer items-center gap-2">
                <input
                  type="radio"
                  name="planner-kind"
                  checked={kind === 'company_status'}
                  onChange={() => setKind('company_status')}
                />
                公司相关备忘
              </label>
            </div>
            {kind === 'company_status' && (
              <div className="space-y-1">
                <Label htmlFor="planner-co">公司名称（可输入搜索，下拉为已投递公司）</Label>
                <Input
                  id="planner-co"
                  list={appliedCompanyNames.length ? companyDatalistId : undefined}
                  value={company}
                  onChange={(e) => setCompany(e.target.value)}
                  placeholder="输入或从列表选择"
                  maxLength={120}
                />
                {appliedCompanyNames.length > 0 ? (
                  <datalist id={companyDatalistId}>
                    {appliedCompanyNames.map((c) => (
                      <option key={c} value={c} />
                    ))}
                  </datalist>
                ) : null}
              </div>
            )}
            <div className="space-y-1">
              <Label htmlFor="planner-title">标题</Label>
              <Input
                id="planner-title"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={kind === 'todo' ? '如：完成作品集 PDF' : '如：二面反馈 / 等 OC'}
                maxLength={200}
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="planner-body">备注（可选）</Label>
              <Textarea
                id="planner-body"
                value={body}
                onChange={(e) => setBody(e.target.value)}
                rows={3}
                maxLength={2000}
                className="resize-y"
              />
            </div>
            {formErr && <p className="text-sm text-red-600">{formErr}</p>}
            <Button type="button" onClick={submit} disabled={pending || !title.trim()}>
              保存到该日
            </Button>
          </div>
        </div>
      )}
    </Card>
  );
}
