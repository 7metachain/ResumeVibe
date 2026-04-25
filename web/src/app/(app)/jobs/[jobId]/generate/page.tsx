import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { getJobDetail } from '@/actions/jobs';
import { findMotherResumeInGroup } from '@/actions/resumeWorkspace';
import { createClient } from '@/lib/supabase/server';
import { Card, CardDescription, CardTitle } from '@/components/ui/card';
import type { JdParsed } from '@/types/database';
import { GenerateForm } from './generate-form';

export default async function GenerateResumePage({
  params,
  searchParams,
}: {
  params: Promise<{ jobId: string }>;
  searchParams: Promise<{ from?: string; group?: string }>;
}) {
  const { jobId } = await params;
  const sp = await searchParams;
  let baseFrom = sp.from;
  const groupId = sp.group;
  const r = await getJobDetail(jobId);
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
  const job = r.data;

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login');

  const [{ data: experiences }, { data: projects }] = await Promise.all([
    supabase
      .from('experiences')
      .select('id,title,company,start_date,end_date,bullets')
      .eq('user_id', user.id)
      .order('display_order'),
    supabase
      .from('projects')
      .select('id,title,summary,role,tech')
      .eq('user_id', user.id)
      .order('display_order'),
  ]);

  // If the user came here via "派生自一份简历"，预选那份简历用过的素材子集。
  // 简化：base 简历的 sections.ref_id 列表 ↔ experience/project id。
  let preselectedExperienceIds: string[] | null = null;
  let preselectedProjectIds: string[] | null = null;
  let jdGroupId: string | undefined;
  let generationKind: 'full' | 'mother' | 'derived' = 'full';
  let parentResumeId: string | undefined;

  if (groupId) {
    jdGroupId = groupId;
    const { data: g } = await supabase
      .from('resume_jd_groups')
      .select('strategy')
      .eq('id', groupId)
      .eq('user_id', user.id)
      .maybeSingle();
    if (g?.strategy === 'mother_cluster') {
      const mother = await findMotherResumeInGroup(groupId);
      if (mother) {
        generationKind = 'derived';
        parentResumeId = mother.id;
        baseFrom = baseFrom ?? mother.id;
      } else {
        generationKind = 'mother';
      }
    } else {
      generationKind = 'full';
    }
  }

  if (baseFrom) {
    const { data: base } = await supabase
      .from('resumes')
      .select('content_jsonb')
      .eq('id', baseFrom)
      .eq('user_id', user.id)
      .maybeSingle();
    type Section = { type: string; ref_id: string };
    const sections = ((base?.content_jsonb as { sections?: Section[] } | null)?.sections ?? []) as Section[];
    preselectedExperienceIds = sections
      .filter((s) => s.type === 'experience')
      .map((s) => s.ref_id);
    preselectedProjectIds = sections
      .filter((s) => s.type === 'project')
      .map((s) => s.ref_id);
  }

  const experienceItems = (experiences ?? []).map((e) => ({
    id: e.id,
    label: `${e.company} · ${e.title}`,
    sub: dateRange(e.start_date, e.end_date),
  }));
  const projectItems = (projects ?? []).map((p) => ({
    id: p.id,
    label: p.title,
    sub: p.role ?? p.summary ?? '',
  }));

  const parsed = (job.jd_parsed_jsonb ?? null) as JdParsed | null;
  const preHints: string[] = [];
  if (parsed) {
    preHints.push(
      ...(parsed.must_skills ?? []).slice(0, 6).map((s) => `优先覆盖：${s}`),
      ...(parsed.nice_skills ?? []).slice(0, 4).map((s) => `加分项：${s}`),
    );
    if (parsed.red_flags?.length) {
      preHints.push(...parsed.red_flags.slice(0, 3).map((s) => `注意：${s}`));
    }
  }

  return (
    <div className="mx-auto max-w-2xl px-6 py-10">
      <div className="flex flex-wrap gap-2 text-sm">
        <Link href="/jobs" className="text-foreground/60 hover:text-foreground">
          ← 岗位市场
        </Link>
        <span className="text-foreground/30">·</span>
        <Link href={`/jobs/${jobId}`} className="text-foreground/60 hover:text-foreground">
          岗位详情
        </Link>
        <span className="text-foreground/30">·</span>
        <Link href="/resumes#resume-jd-groups" className="text-foreground/60 hover:text-foreground">
          我的简历 · 生成简历
        </Link>
      </div>
      <h1 className="mt-4 text-3xl font-semibold">为这个 JD 生成定制简历</h1>
      <p className="mt-2 text-sm text-foreground/60">
        该 JD 来自岗位市场：{job.company} · {job.title}。生成结果会进入「我的简历」，可继续编辑与导出。
        勾选要纳入这份简历的素材，AI 会基于它们改写出针对该岗位的版本；<strong className="text-foreground/80">不会改写</strong>
        你在素材库里的原始经历。
      </p>

      {preHints.length > 0 && (
        <Card className="mt-6 border-sky-500/20 bg-sky-500/[0.04] dark:bg-sky-950/20">
          <CardTitle className="text-base">生成前 · JD 要点（来自解析）</CardTitle>
          <CardDescription className="mt-1 text-xs">对照下方勾选，尽量让素材覆盖硬技能与加分项。</CardDescription>
          <ul className="mt-3 list-disc space-y-1 pl-5 text-sm text-foreground/80">
            {preHints.slice(0, 12).map((t, i) => (
              <li key={i}>{t}</li>
            ))}
          </ul>
        </Card>
      )}

      <div className="mt-8">
        <GenerateForm
          jobId={job.id}
          baseResumeId={baseFrom}
          jdGroupId={jdGroupId}
          generationKind={generationKind}
          parentResumeId={parentResumeId}
          experiences={experienceItems}
          projects={projectItems}
          preselectedExperienceIds={preselectedExperienceIds}
          preselectedProjectIds={preselectedProjectIds}
        />
      </div>
    </div>
  );
}

function dateRange(start: string | null, end: string | null): string {
  const fmt = (s: string | null) => (s ? s.slice(0, 7) : '');
  const startStr = fmt(start);
  const endStr = end ? fmt(end) : '至今';
  if (!startStr && !end) return '';
  return `${startStr || '?'} ～ ${endStr}`;
}
