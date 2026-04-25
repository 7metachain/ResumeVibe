import Link from 'next/link';
import { listApplications } from '@/actions/application';
import { listWeb3OneClickBundles } from '@/actions/web3Apply';
import { STATUS_LABEL, type ApplicationListItem } from '@/actions/application-types';
import { Web3ApplyPanel } from '@/components/web3-apply-panel';
import { Card, CardDescription, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { isDemoJobTags } from '@/lib/demo-jobs-seed';
import type { ApplicationStatus } from '@/types/database';

const KANBAN_COLUMNS: { id: ApplicationStatus | 'interview'; label: string; statuses: ApplicationStatus[] }[] = [
  { id: 'applied', label: '已投递', statuses: ['applied', 'viewed', 'draft'] },
  { id: 'chatting', label: '沟通中', statuses: ['chatting'] },
  { id: 'interview', label: '面试中', statuses: ['interview_1', 'interview_2', 'interview_final'] },
  { id: 'offer', label: 'Offer', statuses: ['offer'] },
  { id: 'rejected', label: '关闭', statuses: ['rejected', 'ghosted'] },
];

export default async function ApplicationsPage() {
  const [applications, web3Bundles] = await Promise.all([listApplications(), listWeb3OneClickBundles()]);

  const oneClickApps = applications.filter((a) => isDemoJobTags(a.job_tags ?? []));
  const manualApps = applications.filter((a) => !isDemoJobTags(a.job_tags ?? []));

  return (
    <div className="mx-auto max-w-[1400px] px-6 py-10">
      <h1 className="sr-only">投递简历</h1>
      <p className="max-w-2xl text-sm text-foreground/60">
        PRD 4.1：下方分<strong className="text-foreground/85">一键投递组</strong>（当前以 Web3 演示标签识别）与
        <strong className="text-foreground/85">手动投递组</strong>；各组内仍按阶段看板展示。当前共 {applications.length}{' '}
        条。
      </p>

      <Web3ApplyPanel bundles={web3Bundles} />

      {applications.length === 0 ? (
        <Card className="mt-8 text-center">
          <CardTitle>还没有投递记录</CardTitle>
          <CardDescription>
            请先到岗位市场选定 JD，在「我的简历 → 生成简历」生成后在投递页标记「我已投递」，即可在此跟进。
          </CardDescription>
          <div className="mt-4">
            <Link href="/jobs">
              <Button>岗位市场</Button>
            </Link>
          </div>
        </Card>
      ) : (
        <div className="mt-10 space-y-12">
          <section>
            <h2 className="text-lg font-semibold">一键投递岗位组</h2>
            <p className="mt-1 text-xs text-foreground/50">
              含 Web3 演示标签的岗位；可与上方「一键投递（演示）」配合。
            </p>
            {oneClickApps.length === 0 ? (
              <p className="mt-4 text-sm text-foreground/45">暂无记录。</p>
            ) : (
              <div className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
                {KANBAN_COLUMNS.map((col) => (
                  <KanbanColumn
                    key={`oc-${col.id}`}
                    label={col.label}
                    items={oneClickApps.filter((a) => col.statuses.includes(a.status))}
                  />
                ))}
              </div>
            )}
          </section>

          <section>
            <h2 className="text-lg font-semibold">手动投递岗位组</h2>
            <p className="mt-1 text-xs text-foreground/50">其余岗位；阶段与首页看板同步。</p>
            <div className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
              {KANBAN_COLUMNS.map((col) => (
                <KanbanColumn
                  key={`mn-${col.id}`}
                  label={col.label}
                  items={manualApps.filter((a) => col.statuses.includes(a.status))}
                />
              ))}
            </div>
          </section>
        </div>
      )}
    </div>
  );
}

function KanbanColumn({
  label,
  items,
}: {
  label: string;
  items: ApplicationListItem[];
}) {
  return (
    <div className="rounded-xl border border-foreground/10 bg-foreground/[0.02] p-3">
      <div className="mb-3 flex items-center justify-between">
        <h3 className="text-sm font-semibold">{label}</h3>
        <span className="text-xs text-foreground/50">{items.length}</span>
      </div>
      <ul className="space-y-2">
        {items.map((a) => (
          <li key={a.id}>
            <Link
              href={`/applications/${a.id}`}
              className="block rounded-lg border border-foreground/10 bg-background p-3 transition-colors hover:border-foreground/30"
            >
              <p className="truncate text-sm font-medium">{a.job_title ?? '未关联岗位'}</p>
              {a.job_company && (
                <p className="mt-0.5 truncate text-xs text-foreground/60">{a.job_company}</p>
              )}
              <div className="mt-2 flex items-center justify-between text-xs text-foreground/40">
                <Badge>{STATUS_LABEL[a.status]}</Badge>
                <span>{relativeShort(a.updated_at)}</span>
              </div>
            </Link>
          </li>
        ))}
        {items.length === 0 && (
          <li className="rounded-lg border border-dashed border-foreground/10 px-3 py-4 text-center text-xs text-foreground/40">
            空
          </li>
        )}
      </ul>
    </div>
  );
}

function relativeShort(iso: string): string {
  const t = new Date(iso).getTime();
  const diff = Date.now() - t;
  const min = Math.floor(diff / 60000);
  if (min < 60) return `${min}m`;
  const hr = Math.floor(min / 60);
  if (hr < 24) return `${hr}h`;
  const day = Math.floor(hr / 24);
  return `${day}d`;
}
