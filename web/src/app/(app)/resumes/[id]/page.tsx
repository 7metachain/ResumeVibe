import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getResume } from '@/actions/resume';
import { createClient } from '@/lib/supabase/server';
import { Card, CardDescription, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { ResumeEditor } from './editor';
import type { ResumeContent } from '@/types/database';

export default async function ResumeDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const r = await getResume(id);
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

  const resume = r.data;
  const content = resume.content_jsonb as ResumeContent;

  const supabase = await createClient();
  let jobInfo: { id: string; title: string; company: string } | null = null;
  if (resume.job_id) {
    const { data } = await supabase
      .from('jobs')
      .select('id,title,company')
      .eq('id', resume.job_id)
      .maybeSingle();
    if (data) jobInfo = data;
  }

  const { data: linkRows } = await supabase.from('resume_job_links').select('job_id').eq('resume_id', resume.id);
  const jdIds = new Set<string>();
  for (const row of linkRows ?? []) {
    if (row.job_id) jdIds.add(row.job_id as string);
  }
  if (resume.job_id) jdIds.add(resume.job_id);
  const jdTotal = jdIds.size;

  const headerTitle =
    jdTotal > 1
      ? `${jobInfo?.title ?? '定制简历'} 等 ${jdTotal} 个 JD`
      : jobInfo
        ? `${jobInfo.title} · ${jobInfo.company}`
        : '定制简历';

  return (
    <div className="mx-auto max-w-3xl px-6 py-10">
      <Link href="/resumes" className="text-sm text-foreground/60 hover:text-foreground">
        ← 我的简历
      </Link>

      <div className="mt-3 flex flex-wrap gap-2 text-sm">
        <Link href="/jobs" className="text-foreground/70 underline-offset-2 hover:text-foreground hover:underline">
          岗位市场
        </Link>
        {jobInfo ? (
          <>
            <span className="text-foreground/30">·</span>
            <Link
              href={`/jobs/${jobInfo.id}`}
              className="text-foreground/70 underline-offset-2 hover:text-foreground hover:underline"
            >
              对应 JD
            </Link>
          </>
        ) : null}
        <span className="text-foreground/30">·</span>
        <Link
          href="/resumes#resume-jd-groups"
          className="text-foreground/70 underline-offset-2 hover:text-foreground hover:underline"
        >
          生成简历工作台
        </Link>
      </div>

      <header className="mt-4 space-y-2">
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="text-3xl font-semibold">{headerTitle}</h1>
          {resume.generation_kind === 'mother' && <Badge variant="success">母简历</Badge>}
          {resume.generation_kind === 'derived' && <Badge variant="info">派生简历</Badge>}
          {resume.generation_kind === 'full' && resume.jd_group_id && (
            <Badge variant="secondary">分组内独立全量</Badge>
          )}
        </div>
        {content.match_analysis && (
          <div className="flex items-center gap-2 text-sm">
            <Badge variant="success">
              匹配度 {Math.round((content.match_analysis.coverage_score ?? 0) * 100)}%
            </Badge>
            {content.match_analysis.weak_points?.length > 0 && (
              <Badge variant="warning">
                {content.match_analysis.weak_points.length} 个薄弱点
              </Badge>
            )}
          </div>
        )}
      </header>

      <div className="mt-6 flex flex-wrap gap-3">
        <a href={`/resumes/${resume.id}/pdf`} target="_blank" rel="noreferrer">
          <Button>下载 PDF（中文）</Button>
        </a>
        <a href={`/resumes/${resume.id}/pdf?lang=en`} target="_blank" rel="noreferrer">
          <Button variant="secondary">下载 PDF（英文版式）</Button>
        </a>
        {jobInfo ? (
          <Link href={`/resumes/${resume.id}/apply`}>
            <Button variant="secondary">前往投递</Button>
          </Link>
        ) : null}
        <Link href={`/resumes/${resume.id}/portfolio`}>
          <Button variant="ghost">生成作品集网页</Button>
        </Link>
        <Link href={`/resumes/${resume.id}/derive`}>
          <Button variant="ghost">派生到新 JD</Button>
        </Link>
      </div>

      {(content.match_analysis?.weak_points?.length ?? 0) > 0 && (
        <Card className="mt-6 border-amber-500/30 bg-amber-500/5">
          <CardTitle className="text-base">这些 JD 要求你的素材没覆盖</CardTitle>
          <ul className="mt-2 list-disc pl-5 text-sm text-foreground/80">
            {(content.match_analysis?.weak_points ?? []).map((w, i) => (
              <li key={i}>{w}</li>
            ))}
          </ul>
          <CardDescription className="mt-3">
            建议：要么补到「简历素材」（如果真的有），要么不要硬投这个岗位。
          </CardDescription>
        </Card>
      )}

      <section className="mt-8">
        <ResumeEditor resumeId={resume.id} content={content} />
      </section>
    </div>
  );
}
