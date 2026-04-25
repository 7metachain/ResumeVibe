import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getJobDetail } from '@/actions/jobs';
import { Card, CardDescription, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { JdAnalysis } from './jd-analysis';
import type { JdParsed } from '@/types/database';

export default async function JobDetailPage({
  params,
}: {
  params: Promise<{ jobId: string }>;
}) {
  const { jobId } = await params;
  const r = await getJobDetail(jobId);
  if (!r.ok) {
    if (r.error.includes('不存在') || r.error.includes('id 不合法')) notFound();
    return (
      <div className="mx-auto max-w-3xl px-6 py-10">
        <Card>
          <CardTitle>加载失败</CardTitle>
          <CardDescription>{r.error}</CardDescription>
        </Card>
      </div>
    );
  }
  const job = r.data;
  const parsed = (job.jd_parsed_jsonb ?? null) as JdParsed | null;

  return (
    <div className="mx-auto max-w-3xl px-6 py-10">
      <Link href="/jobs" className="text-sm text-foreground/60 hover:text-foreground">
        ← 返回岗位列表
      </Link>

      <header className="mt-4">
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="text-3xl font-semibold">{job.title}</h1>
          {job.source === 'manual' && <Badge variant="info">手动</Badge>}
        </div>
        <p className="mt-2 text-foreground/70">
          <span className="font-medium">{job.company}</span>
          {job.city && <> · {job.city}</>}
          {job.salary_text && <> · {job.salary_text}</>}
        </p>
        {(job.exp_text || job.degree_text) && (
          <p className="mt-1 text-sm text-foreground/50">
            {[job.exp_text, job.degree_text].filter(Boolean).join(' · ')}
          </p>
        )}
        {job.tags?.length ? (
          <div className="mt-3 flex flex-wrap gap-1">
            {job.tags.map((t) => (
              <Badge key={t}>{t}</Badge>
            ))}
          </div>
        ) : null}
      </header>

      <div className="mt-6 flex gap-3">
        <Link href={`/jobs/${job.id}/generate`}>
          <Button title="生成结果保存在「我的简历」，可继续编辑与导出">用此 JD 生成简历</Button>
        </Link>
        {job.source_url && !job.source_url.startsWith('manual://') && (
          <a href={job.source_url} target="_blank" rel="noreferrer">
            <Button variant="secondary">跳到原页投递</Button>
          </a>
        )}
      </div>

      <JdAnalysis jobId={job.id} initialParsed={parsed} canParse={!!job.jd_text} />

      <section className="mt-8">
        <h2 className="text-lg font-semibold">JD 全文</h2>
        <article className="mt-3 whitespace-pre-wrap rounded-xl border border-foreground/10 bg-foreground/[0.02] p-5 text-sm leading-relaxed text-foreground/85">
          {job.jd_text || '（这条岗位没有 JD 全文。）'}
        </article>
      </section>
    </div>
  );
}
