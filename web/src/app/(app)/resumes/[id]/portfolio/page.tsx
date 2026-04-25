import Link from 'next/link';
import { notFound } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { Card, CardDescription, CardTitle } from '@/components/ui/card';
import { PortfolioPublishForm } from './publish-form';

export default async function PortfolioCreatePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const { data: resume } = await supabase
    .from('resumes')
    .select('id,content_jsonb')
    .eq('id', id)
    .eq('user_id', user.id)
    .maybeSingle();
  if (!resume) notFound();

  const [{ data: projects }, { data: existing }] = await Promise.all([
    supabase
      .from('projects')
      .select('id,title,summary,tech')
      .eq('user_id', user.id)
      .order('display_order'),
    supabase.from('portfolios').select('slug,theme,selected_project_ids,headline').eq('resume_id', id).maybeSingle(),
  ]);

  return (
    <div className="mx-auto max-w-3xl px-6 py-10">
      <Link href={`/resumes/${id}`} className="text-sm text-foreground/60 hover:text-foreground">
        ← 返回简历
      </Link>
      <h1 className="mt-4 text-3xl font-semibold">生成可分享的作品集网页</h1>
      <p className="mt-2 text-sm text-foreground/60">
        挑选要展示的项目、选择主题，AI 会基于这份简历生成一个公开链接，发给招聘方。
      </p>

      {existing?.slug && (
        <Card className="mt-6 border-emerald-500/30 bg-emerald-500/5">
          <CardTitle className="text-base">已发布</CardTitle>
          <CardDescription>
            当前链接：{' '}
            <Link
              href={`/p/${existing.slug}`}
              className="font-medium text-foreground underline"
              target="_blank"
            >
              /p/{existing.slug}
            </Link>
            。重新发布会更新内容，链接保持不变。
          </CardDescription>
        </Card>
      )}

      <div className="mt-8">
        <PortfolioPublishForm
          resumeId={id}
          allProjects={projects ?? []}
          initial={{
            selectedProjectIds: existing?.selected_project_ids ?? (projects ?? []).slice(0, 3).map((p) => p.id),
            theme: (existing?.theme as 'minimal' | 'cards' | undefined) ?? 'minimal',
            headline: existing?.headline ?? '',
          }}
        />
      </div>
    </div>
  );
}
