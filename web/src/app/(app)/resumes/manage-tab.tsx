import Link from 'next/link';
import type { ApplicationStatus } from '@/types/database';
import { listResumeWorkspaceDashboard } from '@/actions/resumeWorkspace';
import { listResumesWithApplicationStatus } from '@/actions/resume';
import { ResumeJdGroupStrategyControl } from '@/components/resume-jd-group-strategy-control';
import { MoveJobToGroupControl } from '@/components/move-job-to-group-control';
import { Card, CardDescription, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';

function strategyLabel(s: 'mother_cluster' | 'independent_each') {
  return s === 'mother_cluster' ? '一母多胎（建议）' : '独立全量';
}

function kindBadge(k: 'full' | 'mother' | 'derived') {
  if (k === 'mother') return <Badge variant="success">母简历</Badge>;
  if (k === 'derived') return <Badge variant="info">派生</Badge>;
  return <Badge variant="secondary">独立全量</Badge>;
}

function statusBadgeVariant(
  s: ApplicationStatus,
): 'default' | 'secondary' | 'success' | 'info' | 'warning' {
  if (s === 'offer') return 'success';
  if (s === 'rejected' || s === 'ghosted') return 'warning';
  if (s === 'draft') return 'secondary';
  if (s.startsWith('interview') || s === 'chatting' || s === 'viewed') return 'info';
  return 'default';
}

export async function ManageResumesTab() {
  const [dash, resumes] = await Promise.all([
    listResumeWorkspaceDashboard(),
    listResumesWithApplicationStatus(),
  ]);

  const hasAnyResume = resumes.length > 0;
  const hasWorkspace = dash.groups.length > 0 || dash.ungroupedResumes.length > 0;
  const jdGroupOptions = dash.groups.map((x) => ({ id: x.groupId, label: x.displayCompany }));

  return (
    <div className="mt-6">
      <p className="text-sm text-foreground/60">
        从岗位市场加入「待投」后，请先到下方锚点区域<strong className="text-foreground/80">按公司确认分组与生成方式</strong>
        （一份简历<strong className="text-foreground/80">微调</strong>多 JD，或<strong className="text-foreground/80">每岗全量</strong>
        各一份），再逐 JD 点「去生成」。已生成简历汇总在
        <Link href="#resume-list-table" className="underline underline-offset-2">
          简历列表
        </Link>
        ；投递状态请在
        <Link href="/applications" className="underline underline-offset-2">
          投递简历
        </Link>
        更新。
      </p>

      <div id="resume-jd-groups" className="scroll-mt-28">
        {dash.groups.length > 0 && (
          <Card className="mt-8 border-sky-500/25 bg-sky-500/[0.06] dark:bg-sky-950/30">
            <CardTitle className="text-base">按公司：先决定「微调」还是「全量」</CardTitle>
            <div className="mt-2 space-y-2 text-sm text-foreground/70">
              <p>
                每个<strong className="text-foreground/85">公司卡片</strong>对应一批待投 JD。请为该公司选择一种生成策略（可随时改）：
              </p>
              <ul className="list-disc space-y-1 pl-5">
                <li>
                  <strong className="text-foreground/85">一母多胎</strong>：同司多岗、叙事可共用 → 先产出一篇「母简历」，其余
                  JD 在母稿上<strong>派生微调</strong>，省时且口吻一致。
                </li>
                <li>
                  <strong className="text-foreground/85">独立全量</strong>：各 JD 差异大、要单独叙事 → 该公司下<strong>每个 JD
                  各生成一份完整简历</strong>。
                </li>
              </ul>
              <p className="text-xs text-foreground/55">
                每次打开本页会与「待投」同步：新加入的岗位按公司自动进组；不在待投的会从分组里移除。同司多条新建组时默认一母多胎，单条默认独立全量；策略与每条
                JD 所在分组均可手动调整。
              </p>
            </div>
          </Card>
        )}

        {!dash.hasShortlist && dash.groups.length === 0 && (
          <Card className="mt-8 border-dashed border-foreground/20">
            <CardTitle className="text-base">还没有 JD 分组</CardTitle>
            <CardDescription className="mt-1">
              请先在岗位市场把意向岗位加入「待投」；回到本页后会按<strong>公司</strong>自动建组。建组后即可为每个公司选择
              <strong>微调派生</strong>或<strong>独立全量</strong>。
            </CardDescription>
            <div className="mt-4">
              <Link href="/jobs">
                <Button>去岗位市场</Button>
              </Link>
            </div>
          </Card>
        )}

        {dash.groups.length > 0 && (
          <div className="mt-8 space-y-8">
            {dash.groups.map((g) => (
              <section key={g.groupId} className="rounded-xl border border-foreground/10 p-5">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <h2 className="text-lg font-semibold">{g.displayCompany}</h2>
                    <p className="mt-1 text-xs text-foreground/50">
                      当前：{strategyLabel(g.strategy)} — 用下方下拉切换为该公司所有待投 JD 统一生效。
                    </p>
                    <ResumeJdGroupStrategyControl groupId={g.groupId} strategy={g.strategy} />
                  </div>
                  <Badge variant={g.strategy === 'mother_cluster' ? 'info' : 'default'}>
                    {g.jobs.filter((j) => j.status === 'generated').length}/{g.jobs.length} 已生成
                  </Badge>
                </div>
                <ul className="mt-4 space-y-3">
                  {g.jobs.map((j) => (
                    <li
                      key={j.jobId}
                      className="flex flex-col gap-2 rounded-lg border border-foreground/10 bg-foreground/[0.02] p-4 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-medium text-foreground">{j.title}</span>
                          {j.city ? (
                            <span className="text-sm text-foreground/55">· {j.city}</span>
                          ) : null}
                          {j.status === 'generated' ? (
                            <Badge variant="success">已生成</Badge>
                          ) : (
                            <Badge variant="secondary">待生成</Badge>
                          )}
                        </div>
                        {j.resumes.length > 0 && (
                          <div className="mt-2 flex flex-wrap items-center gap-2">
                            {j.resumes.map((r) => (
                              <Link
                                key={r.id}
                                href={`/resumes/${r.id}`}
                                className="inline-flex items-center gap-1.5 rounded-md border border-foreground/15 bg-background px-2 py-1 text-xs hover:border-foreground/30"
                              >
                                {kindBadge(r.generationKind)}
                                <span className="text-foreground/70">打开简历</span>
                              </Link>
                            ))}
                          </div>
                        )}
                      </div>
                      <div className="flex min-w-0 flex-1 flex-col gap-2 sm:items-end">
                        <div className="flex shrink-0 flex-wrap gap-2">
                          <Link href={`/jobs/${j.jobId}`}>
                            <Button variant="ghost" size="sm">
                              看 JD
                            </Button>
                          </Link>
                          <Link href={`/jobs/${j.jobId}/generate?group=${g.groupId}`}>
                            <Button size="sm" variant={j.status === 'generated' ? 'secondary' : 'primary'}>
                              {j.status === 'generated' ? '再生成一版' : '去生成'}
                            </Button>
                          </Link>
                        </div>
                        <MoveJobToGroupControl
                          jobId={j.jobId}
                          currentGroupId={g.groupId}
                          groups={jdGroupOptions}
                        />
                      </div>
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </div>
        )}

        {dash.ungroupedResumes.length > 0 && (
          <section className="mt-10">
            <h2 className="text-sm font-semibold text-foreground/80">未纳入分组的简历</h2>
            <p className="mt-1 text-xs text-foreground/50">
              一般为分组功能上线前生成的记录；仍可照常编辑与导出。
            </p>
            <ul className="mt-3 space-y-2">
              {dash.ungroupedResumes.map((r) => (
                <li key={r.id}>
                  <Link
                    href={`/resumes/${r.id}`}
                    className="flex items-center justify-between rounded-lg border border-foreground/10 px-4 py-3 text-sm hover:border-foreground/30"
                  >
                    <span className="truncate">
                      {r.job_title ?? '定制简历'} · {r.headline || '无 headline'}
                    </span>
                    {kindBadge(r.generation_kind)}
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>

      {hasAnyResume && (
        <Card id="resume-list-table" className="mt-10 scroll-mt-28 overflow-hidden p-0">
          <div className="border-b border-foreground/10 px-5 py-4">
            <CardTitle className="text-base">简历列表</CardTitle>
            <CardDescription className="mt-1 text-xs">
              共 {resumes.length} 份 · 投递状态按「关联 resume 的投递」优先，否则按主岗位 job 匹配。
            </CardDescription>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-left text-sm">
              <thead className="border-b border-foreground/10 bg-foreground/[0.03] text-xs text-foreground/50">
                <tr>
                  <th className="px-4 py-3 font-medium">创建时间</th>
                  <th className="px-4 py-3 font-medium">简历标题</th>
                  <th className="px-4 py-3 font-medium">主岗位</th>
                  <th className="px-4 py-3 font-medium">类型</th>
                  <th className="px-4 py-3 font-medium">投递状态</th>
                  <th className="px-4 py-3 font-medium">操作</th>
                </tr>
              </thead>
              <tbody>
                {resumes.map((r) => (
                  <tr key={r.id} className="border-b border-foreground/5 last:border-0">
                    <td className="whitespace-nowrap px-4 py-3 text-foreground/60">
                      {new Date(r.created_at).toLocaleDateString('zh-CN')}
                    </td>
                    <td className="max-w-[200px] px-4 py-3">
                      <span className="line-clamp-2 text-foreground">{r.headline || '（无标题）'}</span>
                    </td>
                    <td className="max-w-[220px] px-4 py-3 text-foreground/80">
                      <span className="line-clamp-2">
                        {r.job_title ? `${r.job_title}` : '—'}
                        {r.job_company ? (
                          <span className="text-foreground/50"> · {r.job_company}</span>
                        ) : null}
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3">{kindBadge(r.generation_kind)}</td>
                    <td className="whitespace-nowrap px-4 py-3">
                      {r.application ? (
                        <Link href={`/applications/${r.application.id}`}>
                          <Badge variant={statusBadgeVariant(r.application.status)}>
                            {r.application.statusLabel}
                          </Badge>
                        </Link>
                      ) : (
                        <span className="text-foreground/40">未关联投递</span>
                      )}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3">
                      <Link href={`/resumes/${r.id}`}>
                        <Button variant="ghost" size="sm">
                          打开
                        </Button>
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {!hasWorkspace && !hasAnyResume && (
        <Card className="mt-8 text-center">
          <CardTitle>还没有简历</CardTitle>
          <CardDescription>
            请先到岗位市场加入待投 JD；分组生成后，会在此按公司展示进度。也可从任意岗位详情进入「生成简历」。
          </CardDescription>
          <div className="mt-4">
            <Link href="/jobs">
              <Button>去岗位市场</Button>
            </Link>
          </div>
        </Card>
      )}
    </div>
  );
}
