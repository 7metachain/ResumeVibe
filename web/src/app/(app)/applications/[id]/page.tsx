import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getApplication } from '@/actions/application';
import { STATUS_LABEL } from '@/actions/application-types';
import { Card, CardDescription, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { ApplicationControls } from './controls';

export default async function ApplicationDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const r = await getApplication(id);
  if (!r.ok) {
    if (r.error.includes('不存在')) notFound();
    return (
      <div className="mx-auto max-w-3xl px-6 py-10">
        <Card>
          <CardTitle>加载失败</CardTitle>
          <CardDescription>{r.error}</CardDescription>
        </Card>
      </div>
    );
  }
  const app = r.data;

  return (
    <div className="mx-auto max-w-3xl px-6 py-10">
      <Link href="/applications" className="text-sm text-foreground/60 hover:text-foreground">
        ← 投递看板
      </Link>

      <header className="mt-4 flex items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold">
            {app.job?.title ?? '未关联岗位'}
          </h1>
          {app.job?.company && (
            <p className="mt-1 text-foreground/70">{app.job.company}</p>
          )}
          {app.resume_headline && (
            <p className="mt-2 text-sm text-foreground/50">{app.resume_headline}</p>
          )}
        </div>
        <Badge variant={statusVariant(app.status)}>{STATUS_LABEL[app.status]}</Badge>
      </header>

      <div className="mt-4 flex flex-wrap gap-2">
        {app.resume_id && (
          <Link href={`/resumes/${app.resume_id}`}>
            <Button variant="ghost" size="sm">
              查看简历
            </Button>
          </Link>
        )}
        {app.job?.source_url && !app.job.source_url.startsWith('manual://') && (
          <a href={app.job.source_url} target="_blank" rel="noreferrer">
            <Button variant="ghost" size="sm">
              查看 JD ↗
            </Button>
          </a>
        )}
      </div>

      <ApplicationControls
        applicationId={app.id}
        currentStatus={app.status}
        initialNotes={app.notes}
      />

      <section className="mt-10">
        <h2 className="text-lg font-semibold">状态历史</h2>
        <ol className="mt-3 space-y-3">
          {app.status_history.length === 0 && (
            <li className="text-sm text-foreground/40">尚未有状态变更记录</li>
          )}
          {app.status_history
            .slice()
            .reverse()
            .map((entry, i) => (
              <li
                key={i}
                className="flex gap-3 rounded-lg border border-foreground/10 p-3"
              >
                <Badge variant={statusVariant(entry.status)}>
                  {STATUS_LABEL[entry.status]}
                </Badge>
                <div className="flex-1 text-sm">
                  <p className="text-foreground/60">
                    {new Date(entry.at).toLocaleString('zh-CN')}
                  </p>
                  {entry.note && <p className="mt-1 text-foreground/80">{entry.note}</p>}
                </div>
              </li>
            ))}
        </ol>
      </section>
    </div>
  );
}

function statusVariant(s: string): 'success' | 'warning' | 'info' | 'default' {
  if (s === 'offer') return 'success';
  if (s === 'rejected' || s === 'ghosted') return 'warning';
  if (s.startsWith('interview')) return 'info';
  return 'default';
}
