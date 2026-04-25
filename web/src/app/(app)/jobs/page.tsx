import Link from 'next/link';
import { searchJobs, getRecommendedJobs } from '@/actions/jobs';
import { listSavedApplyJobs } from '@/actions/savedApplyJobs';
import { createClient } from '@/lib/supabase/server';
import { parseJobRecsCache } from '@/lib/job-recs-cache';
import { JobRowWithShortlist } from '@/components/jobs/job-row-with-shortlist';
import { JobsShortlistSidebar } from '@/components/jobs/jobs-shortlist-sidebar';
import { Card, CardDescription, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { JobsFilters } from './filters';
import { RecommendedSection } from './recommended';
import { LlmDirectionsSidebar } from './llm-directions-sidebar';
import type { Database } from '@/types/database';
import { isDemoJobTags } from '@/lib/demo-jobs-seed';

type JobRow = Pick<
  Database['public']['Tables']['jobs']['Row'],
  | 'id'
  | 'source'
  | 'title'
  | 'company'
  | 'city'
  | 'salary_text'
  | 'salary_min'
  | 'salary_max'
  | 'tags'
  | 'last_seen_at'
>;

interface SearchParams {
  q?: string;
  city?: string;
  source?: string;
  page?: string;
}

export default async function JobsPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const sp = await searchParams;
  const filters = {
    q: sp.q ?? '',
    city: sp.city ?? '',
    source: (sp.source as 'boss' | 'manual' | 'all' | undefined) ?? 'all',
    page: Number(sp.page ?? '1') || 1,
  };

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const profilePromise =
    user != null
      ? supabase.from('profiles').select('basics_jsonb').eq('user_id', user.id).maybeSingle()
      : Promise.resolve({ data: null });

  const [result, recResult, profileRes, shortlistResult] = await Promise.all([
    searchJobs(filters),
    getRecommendedJobs(8),
    profilePromise,
    listSavedApplyJobs(),
  ]);

  const llmDirections = parseJobRecsCache(profileRes.data?.basics_jsonb);
  const shortlist: JobRow[] = shortlistResult.ok ? shortlistResult.data : [];
  const savedJobIds = new Set(shortlist.map((j) => j.id));

  if (!result.ok) {
    return (
      <div className="mx-auto max-w-6xl px-6 py-10">
        <Card>
          <CardTitle>加载失败</CardTitle>
          <CardDescription>{result.error}</CardDescription>
        </Card>
      </div>
    );
  }

  const recommendations = recResult.ok ? recResult.data : [];
  const { jobs, total, page, pageSize, cities } = result.data;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const jobsList = jobs as JobRow[];
  const showDemoHint = jobsList.some((j) => isDemoJobTags(j.tags));

  let anyRecommendedInShortlist = false;
  if (llmDirections?.recommendations) {
    for (const r of llmDirections.recommendations) {
      const jid = (r as { job_id?: string }).job_id;
      if (typeof jid === 'string' && savedJobIds.has(jid)) {
        anyRecommendedInShortlist = true;
        break;
      }
    }
  }
  if (!anyRecommendedInShortlist) {
    for (const j of recommendations) {
      if (savedJobIds.has(j.id)) {
        anyRecommendedInShortlist = true;
        break;
      }
    }
  }
  const canOpenGenerateHub = shortlist.length > 0 || anyRecommendedInShortlist;

  return (
    <div className="mx-auto max-w-6xl px-6 py-10">
      <h1 className="sr-only">岗位市场</h1>
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <h2 className="text-lg font-semibold text-foreground">岗位市场</h2>
          <p className="mt-2 max-w-2xl text-sm text-foreground/60">
            在右侧<strong className="text-foreground/80">搜索</strong>并把 JD{' '}
            <strong className="text-foreground/80">加入左侧待投</strong>。待投就绪后，前往
            <strong className="text-foreground/80">我的简历 → 生成简历</strong>
            按公司查看分组，并选择「一母多胎微调」或「每岗独立全量」批量生成简历。当前共 {total} 条在线 JD。
          </p>
        </div>
        <div className="shrink-0 sm:pt-0.5">
          {canOpenGenerateHub ? (
            <Link href="/resumes#resume-jd-groups" className="block">
              <Button size="lg" className="w-full min-w-[12rem] sm:w-auto">
                生成简历
              </Button>
            </Link>
          ) : (
            <Button
              size="lg"
              className="w-full min-w-[12rem] sm:w-auto"
              disabled
              title="请先在左侧待投加入岗位，或将下方 AI 推荐岗位加入待投"
            >
              生成简历
            </Button>
          )}
        </div>
      </div>

      <div className="mt-8 grid gap-8 lg:grid-cols-[minmax(280px,380px)_1fr] lg:items-start">
        <aside className="space-y-8 lg:sticky lg:top-6">
          <section className="space-y-3">
            <div>
              <h2 className="text-sm font-semibold text-foreground/90">待投岗位</h2>
              <p className="mt-1 text-xs text-foreground/50">
                从右侧搜索结果或下方 AI 推荐中加入；这里汇总你准备投递的全部 JD。
              </p>
            </div>
            {shortlist.length === 0 ? (
              <Card className="border-dashed border-foreground/20 bg-foreground/[0.02] py-6 text-center">
                <CardTitle className="text-base">还没有待投</CardTitle>
                <CardDescription className="mt-1">
                  在右侧列表点击「加入待投」，或从下方 AI 推荐里加入。
                </CardDescription>
              </Card>
            ) : (
              <JobsShortlistSidebar
                key={[...shortlist]
                  .map((j) => j.id)
                  .sort()
                  .join(',')}
                initialJobs={shortlist}
              />
            )}
          </section>

          <section className="space-y-3">
            <div>
              <h2 className="text-sm font-semibold text-foreground/90">AI 推荐</h2>
              <p className="mt-1 text-xs text-foreground/50">
                基于求职意图与素材，从岗位池匹配；也可一键加入待投。
              </p>
            </div>
            {recommendations.length > 0 ? (
              <RecommendedSection items={recommendations} savedJobIds={savedJobIds} />
            ) : llmDirections ? (
              <p className="text-xs text-foreground/55">
                当前规则匹配较少，下方为结合岗位池与素材的 AI 推荐（真实 JD）。
              </p>
            ) : (
              <RecommendedSection items={[]} savedJobIds={savedJobIds} />
            )}
            {llmDirections && (
              <LlmDirectionsSidebar cache={llmDirections} savedJobIds={savedJobIds} />
            )}
          </section>
        </aside>

        <div className="min-w-0">
          <div className="mb-2">
            <h2 className="text-sm font-semibold text-foreground/90">搜索岗位池</h2>
            <p className="mt-1 text-xs text-foreground/50">
              支持岗位名、公司名或 JD 关键词；选中后加入左侧待投。
            </p>
          </div>
          <JobsFilters
            defaultQ={filters.q}
            defaultCity={filters.city}
            defaultSource={filters.source}
            cities={cities}
          />

          {showDemoHint && (
            <p className="mt-4 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-foreground/75">
              当前列表包含<strong className="text-foreground/90">自动注入的演示岗位</strong>
              （岗位池暂无在线 JD 时写入，便于走通待投与简历生成）。接入真实数据源后可用环境变量{' '}
              <code className="rounded bg-foreground/10 px-1">SEED_DEMO_JOBS=0</code> 关闭自动注入。
            </p>
          )}

          {jobs.length === 0 ? (
            <EmptyState hasFilters={!!(filters.q || filters.city || filters.source !== 'all')} />
          ) : (
            <>
              <ul className="mt-6 space-y-3">
                {jobsList.map((j) => (
                  <li key={j.id}>
                    <JobRowWithShortlist
                      jobId={j.id}
                      href={`/jobs/${j.id}`}
                      initiallySaved={savedJobIds.has(j.id)}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <h3 className="truncate text-base font-semibold">{j.title}</h3>
                            {isDemoJobTags(j.tags) && <Badge variant="warning">演示</Badge>}
                            {j.source === 'manual' && !isDemoJobTags(j.tags) && (
                              <Badge variant="info">手动</Badge>
                            )}
                          </div>
                          <p className="mt-1 truncate text-sm text-foreground/70">
                            {j.company}
                            {j.city ? ` · ${j.city}` : ''}
                          </p>
                        </div>
                        <div className="shrink-0 text-right">
                          <p className="text-sm font-medium text-foreground/90">
                            {j.salary_text ??
                              (j.salary_min && j.salary_max
                                ? `${j.salary_min}-${j.salary_max}K`
                                : '面议')}
                          </p>
                          <p className="mt-1 text-xs text-foreground/40">
                            {formatRelative(j.last_seen_at)}
                          </p>
                        </div>
                      </div>
                      {j.tags?.length ? (
                        <div className="mt-3 flex flex-wrap gap-1">
                          {j.tags.slice(0, 6).map((t) => (
                            <Badge key={t}>{t}</Badge>
                          ))}
                        </div>
                      ) : null}
                    </JobRowWithShortlist>
                  </li>
                ))}
              </ul>

              <Pagination page={page} totalPages={totalPages} sp={sp} />
            </>
          )}
        </div>
      </div>
    </div>
  );
}

function EmptyState({ hasFilters }: { hasFilters: boolean }) {
  return (
    <Card className="mt-6 text-center">
      <CardTitle>{hasFilters ? '没有匹配的岗位' : '岗位池还是空的'}</CardTitle>
      <CardDescription>
        {hasFilters
          ? '试试放宽筛选条件，或粘贴 JD 扩充岗位池后再加入待投。'
          : '可先使用顶栏「粘贴 JD 生成简历」录入站外岗位；若岗位池完全为空，刷新本页后系统会自动写入一批演示 JD。'}
      </CardDescription>
      <div className="mt-4 flex justify-center gap-2">
        <Link href="/jobs/paste">
          <Button>粘贴 JD</Button>
        </Link>
        {hasFilters && (
          <Link href="/jobs">
            <Button variant="ghost">清除筛选</Button>
          </Link>
        )}
      </div>
    </Card>
  );
}

function Pagination({
  page,
  totalPages,
  sp,
}: {
  page: number;
  totalPages: number;
  sp: SearchParams;
}) {
  if (totalPages <= 1) return null;
  const buildHref = (p: number) => {
    const params = new URLSearchParams();
    if (sp.q) params.set('q', sp.q);
    if (sp.city) params.set('city', sp.city);
    if (sp.source) params.set('source', sp.source);
    if (p > 1) params.set('page', String(p));
    return `/jobs${params.toString() ? `?${params.toString()}` : ''}`;
  };
  return (
    <div className="mt-6 flex items-center justify-between text-sm text-foreground/60">
      <span>
        第 {page} / {totalPages} 页
      </span>
      <div className="flex gap-2">
        {page > 1 ? (
          <Link href={buildHref(page - 1)}>
            <Button variant="ghost" size="sm">
              上一页
            </Button>
          </Link>
        ) : (
          <Button variant="ghost" size="sm" disabled>
            上一页
          </Button>
        )}
        {page < totalPages ? (
          <Link href={buildHref(page + 1)}>
            <Button variant="ghost" size="sm">
              下一页
            </Button>
          </Link>
        ) : (
          <Button variant="ghost" size="sm" disabled>
            下一页
          </Button>
        )}
      </div>
    </div>
  );
}

function formatRelative(iso: string): string {
  const t = new Date(iso).getTime();
  const diff = Date.now() - t;
  const min = Math.floor(diff / 60000);
  if (min < 60) return `${Math.max(1, min)} 分钟前`;
  const hr = Math.floor(min / 60);
  if (hr < 24) return `${hr} 小时前`;
  const day = Math.floor(hr / 24);
  if (day < 30) return `${day} 天前`;
  return new Date(iso).toLocaleDateString('zh-CN');
}
