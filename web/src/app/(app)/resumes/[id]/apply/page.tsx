import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getResume } from '@/actions/resume';
import { createClient } from '@/lib/supabase/server';
import { Card, CardDescription, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { ApplyPanel } from './apply-panel';

export default async function ApplyPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const r = await getResume(id);
  if (!r.ok) {
    if (r.error.includes('不存在')) notFound();
    return (
      <div className="mx-auto max-w-2xl px-6 py-10">
        <Card>
          <CardTitle>加载失败</CardTitle>
          <CardDescription>{r.error}</CardDescription>
        </Card>
      </div>
    );
  }
  const resume = r.data;

  // Pull job + check existing application.
  let job: { id: string; title: string; company: string; source_url: string } | null = null;
  let existingApplicationId: string | null = null;
  if (resume.job_id) {
    const supabase = await createClient();
    const [{ data: jobData }, { data: appData }] = await Promise.all([
      supabase
        .from('jobs')
        .select('id,title,company,source_url')
        .eq('id', resume.job_id)
        .maybeSingle(),
      supabase
        .from('applications')
        .select('id')
        .eq('resume_id', resume.id)
        .eq('job_id', resume.job_id)
        .maybeSingle(),
    ]);
    job = jobData ?? null;
    existingApplicationId = appData?.id ?? null;
  }

  if (!job) {
    return (
      <div className="mx-auto max-w-2xl px-6 py-10">
        <Link href={`/resumes/${id}`} className="text-sm text-foreground/60 hover:text-foreground">
          ← 返回简历
        </Link>
        <Card className="mt-6">
          <CardTitle>这份简历没有关联岗位</CardTitle>
          <CardDescription>
            投递追踪需要绑定一个岗位。回到岗位市场，选一个 JD 重新生成简历。
          </CardDescription>
          <div className="mt-4">
            <Link href="/jobs">
              <Button>去岗位市场</Button>
            </Link>
          </div>
        </Card>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-3xl px-6 py-10">
      <Link href={`/resumes/${id}`} className="text-sm text-foreground/60 hover:text-foreground">
        ← 返回简历
      </Link>
      <h1 className="mt-4 text-3xl font-semibold">投递包</h1>
      <p className="mt-2 text-sm text-foreground/60">
        投递 <strong>{job.company}</strong> · <strong>{job.title}</strong>。完成投递后点
        「我已投递」开始追踪。
      </p>

      {existingApplicationId && (
        <Card className="mt-6 border-emerald-500/30 bg-emerald-500/5">
          <CardTitle className="flex items-center gap-2 text-base">
            已记录此投递
            <Badge variant="success">追踪中</Badge>
          </CardTitle>
          <CardDescription>
            <Link
              href={`/applications/${existingApplicationId}`}
              className="font-medium text-foreground underline"
            >
              查看追踪详情
            </Link>{' '}
            · 重新点击「我已投递」会更新投递时间。
          </CardDescription>
        </Card>
      )}

      <ApplyPanel
        resumeId={resume.id}
        jobId={job.id}
        jobUrl={job.source_url.startsWith('manual://') ? null : job.source_url}
      />
    </div>
  );
}
