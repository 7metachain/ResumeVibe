import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { searchJobs } from '@/actions/jobs';
import { Card, CardDescription, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';

/**
 * "Derive this resume to a different JD" — Q1 Mixed model.
 *
 * Lists the user's recent jobs (search-filterable) and links to the standard
 * generate flow with `?from=<resumeId>` so generate-form pre-checks the same
 * experiences/projects the original resume used.
 */
export default async function DerivePage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ q?: string }>;
}) {
  const { id } = await params;
  const { q } = await searchParams;

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login');

  // Verify ownership of the source resume.
  const { data: source } = await supabase
    .from('resumes')
    .select('id,job_id,jobs(title,company)')
    .eq('id', id)
    .eq('user_id', user.id)
    .maybeSingle();
  if (!source) notFound();
  const sourceJob = source.jobs as { title: string; company: string } | null;

  const r = await searchJobs({ q: q ?? '', source: 'all', page: 1 });
  const jobs = r.ok ? r.data.jobs : [];

  return (
    <div className="mx-auto max-w-3xl px-6 py-10">
      <Link href={`/resumes/${id}`} className="text-sm text-foreground/60 hover:text-foreground">
        ← 返回简历
      </Link>
      <h1 className="mt-4 text-3xl font-semibold">派生到新 JD</h1>
      <p className="mt-2 text-sm text-foreground/60">
        基于这份简历的素材组合，针对另一个岗位重新生成。原简历不会被修改。
      </p>

      {sourceJob && (
        <Card className="mt-6 border-foreground/15 bg-foreground/[0.03]">
          <CardTitle className="text-base">原始岗位</CardTitle>
          <CardDescription>
            {sourceJob.company} · {sourceJob.title}
          </CardDescription>
        </Card>
      )}

      <form className="mt-6" action={`/resumes/${id}/derive`}>
        <input
          name="q"
          defaultValue={q ?? ''}
          placeholder="搜索岗位 / 公司"
          className="h-10 w-full rounded-md border border-foreground/15 bg-transparent px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-foreground/30"
        />
      </form>

      {jobs.length === 0 ? (
        <Card className="mt-6 text-center">
          <CardTitle>没有匹配的岗位</CardTitle>
          <CardDescription>
            可以去岗位市场粘贴一个 JD，再回来派生。
          </CardDescription>
          <div className="mt-4">
            <Link href="/jobs/paste">
              <Button>粘贴一个 JD</Button>
            </Link>
          </div>
        </Card>
      ) : (
        <ul className="mt-6 space-y-2">
          {jobs.slice(0, 30).map((j) => (
            <li key={j.id}>
              <Link
                href={`/jobs/${j.id}/generate?from=${id}`}
                className="block rounded-lg border border-foreground/10 p-4 transition-colors hover:border-foreground/30"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <h3 className="truncate text-sm font-semibold">{j.title}</h3>
                      {j.source === 'manual' && <Badge variant="info">手动</Badge>}
                    </div>
                    <p className="mt-0.5 truncate text-xs text-foreground/60">
                      {j.company}
                      {j.city ? ` · ${j.city}` : ''}
                    </p>
                  </div>
                  <span className="shrink-0 text-xs text-foreground/40">
                    {j.salary_text ??
                      (j.salary_min && j.salary_max
                        ? `${j.salary_min}-${j.salary_max}K`
                        : '')}
                  </span>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
