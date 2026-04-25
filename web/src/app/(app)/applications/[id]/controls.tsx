'use client';

import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import {
  updateApplicationStatus,
  updateApplicationNotes,
  deleteApplication,
} from '@/actions/application';
import { STATUS_LABEL, APPLICATION_STATUSES } from '@/actions/application-types';
import { Button } from '@/components/ui/button';
import { Select } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import type { ApplicationStatus } from '@/types/database';

interface Props {
  applicationId: string;
  currentStatus: ApplicationStatus;
  initialNotes: string;
}

export function ApplicationControls({ applicationId, currentStatus, initialNotes }: Props) {
  const router = useRouter();
  const [status, setStatus] = useState<ApplicationStatus>(currentStatus);
  const [statusNote, setStatusNote] = useState('');
  const [notes, setNotes] = useState(initialNotes);
  const [statusPending, startStatusTransition] = useTransition();
  const [notesPending, startNotesTransition] = useTransition();
  const [deletePending, startDeleteTransition] = useTransition();
  const [statusMsg, setStatusMsg] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [notesMsg, setNotesMsg] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  function applyStatus() {
    setStatusMsg(null);
    startStatusTransition(async () => {
      const r = await updateApplicationStatus({
        applicationId,
        status,
        note: statusNote || undefined,
      });
      if (r.ok) {
        setStatusMsg({ kind: 'ok', text: '状态已更新' });
        setStatusNote('');
      } else setStatusMsg({ kind: 'err', text: r.error });
    });
  }

  function saveNotes() {
    setNotesMsg(null);
    startNotesTransition(async () => {
      const r = await updateApplicationNotes({ applicationId, notes });
      setNotesMsg(
        r.ok ? { kind: 'ok', text: '备注已保存' } : { kind: 'err', text: r.error },
      );
    });
  }

  function remove() {
    if (!confirm('确认删除这条投递记录？历史也会一起删掉。')) return;
    startDeleteTransition(async () => {
      const r = await deleteApplication(applicationId);
      if (r.ok) router.push('/applications');
      else setStatusMsg({ kind: 'err', text: r.error });
    });
  }

  return (
    <>
      <section className="mt-8 rounded-xl border border-foreground/10 p-5">
        <h2 className="text-base font-semibold">更新状态</h2>
        <div className="mt-4 grid gap-3 md:grid-cols-[200px_1fr_auto]">
          <Select
            value={status}
            onChange={(e) => setStatus(e.target.value as ApplicationStatus)}
          >
            {APPLICATION_STATUSES.map((s) => (
              <option key={s} value={s}>
                {STATUS_LABEL[s]}
              </option>
            ))}
          </Select>
          <Input
            value={statusNote}
            onChange={(e) => setStatusNote(e.target.value)}
            placeholder="备注（如：HR 老张约一面 周三 14:00）"
          />
          <Button onClick={applyStatus} loading={statusPending}>
            记录
          </Button>
        </div>
        {statusMsg && (
          <p
            className={
              statusMsg.kind === 'ok'
                ? 'mt-3 text-sm text-emerald-600'
                : 'mt-3 text-sm text-red-600'
            }
          >
            {statusMsg.text}
          </p>
        )}
      </section>

      <section className="mt-6 rounded-xl border border-foreground/10 p-5">
        <Label htmlFor="app-notes">个人笔记</Label>
        <p className="mt-1 text-xs text-foreground/55">
          可自由记录面试轮次、题目与表现、面试官反馈、是否进入下一轮或挂掉原因、Offer
          谈判等；与上方「状态」配合即可完整还原求职过程。
        </p>
        <Textarea
          id="app-notes"
          rows={4}
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          className="mt-2"
          placeholder="例如：一面 45min，深挖项目 X；二面系统题；HR 口头 OC 待书面…"
        />
        <div className="mt-3 flex items-center justify-between">
          {notesMsg && (
            <span
              className={
                notesMsg.kind === 'ok' ? 'text-sm text-emerald-600' : 'text-sm text-red-600'
              }
            >
              {notesMsg.text}
            </span>
          )}
          <Button size="sm" onClick={saveNotes} loading={notesPending}>
            保存笔记
          </Button>
        </div>
      </section>

      <div className="mt-6 flex justify-end">
        <Button variant="ghost" size="sm" onClick={remove} loading={deletePending}>
          删除投递记录
        </Button>
      </div>
    </>
  );
}
