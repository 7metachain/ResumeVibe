import Link from 'next/link';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { ProfileForm } from './profile-form';
import { ExperienceList } from './experience-list';
import { ProjectList } from './project-list';
import { AttachmentsForm } from './attachments-form';
import { Button } from '@/components/ui/button';
import type { Attachment } from '@/lib/profile-attachments';

export default async function ReviewPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login');

  const [{ data: profile }, { data: experiences }, { data: projects }] = await Promise.all([
    supabase.from('profiles').select('*').eq('user_id', user.id).maybeSingle(),
    supabase
      .from('experiences')
      .select('*')
      .eq('user_id', user.id)
      .order('display_order'),
    supabase.from('projects').select('*').eq('user_id', user.id).order('display_order'),
  ]);

  return (
    <div className="mx-auto max-w-3xl px-6 py-10">
      <Link
        href="/onboarding"
        className="text-sm text-foreground/60 hover:text-foreground"
      >
        ← 返回素材总览
      </Link>
      <h1 className="mt-4 text-3xl font-semibold">校对素材</h1>
      <p className="mt-2 text-sm text-foreground/60">
        AI 解析可能漏掉细节或弄错时间。花 5 分钟校对，后续 AI 生成会精准 10 倍。
      </p>

      <section className="mt-8">
        <h2 className="text-lg font-semibold">基础信息</h2>
        <ProfileForm
          initial={{
            name: profile?.name ?? '',
            headline: profile?.headline ?? '',
            phone: profile?.phone ?? '',
            links: Array.isArray(profile?.links)
              ? (profile?.links as { type: string; url: string }[])
              : [],
          }}
        />
      </section>

      <section className="mt-10">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold">工作经历</h2>
          <span className="text-sm text-foreground/50">{experiences?.length ?? 0} 条</span>
        </div>
        <ExperienceList
          initial={(experiences ?? []).map((e) => ({
            id: e.id,
            title: e.title,
            company: e.company,
            start_date: e.start_date ? e.start_date.slice(0, 7) : '',
            end_date: e.end_date ? e.end_date.slice(0, 7) : '',
            bullets: Array.isArray(e.bullets) ? (e.bullets as string[]) : [],
          }))}
        />
      </section>

      <section id="attachments" className="mt-10">
        <h2 className="text-lg font-semibold">多媒体附件</h2>
        <p className="mt-1 text-sm text-foreground/55">
          视频展示 / Figma 设计稿 / 个人网站 / GitHub — 让招聘方能直接看到你的作品。
        </p>
        <AttachmentsForm initial={extractAttachments(profile?.basics_jsonb)} />
      </section>

      <section className="mt-10">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold">项目作品</h2>
          <span className="text-sm text-foreground/50">{projects?.length ?? 0} 个</span>
        </div>
        <ProjectList
          initial={(projects ?? []).map((p) => ({
            id: p.id,
            title: p.title,
            summary: p.summary ?? '',
            role: p.role ?? '',
            tech: p.tech ?? [],
            links: Array.isArray(p.links)
              ? (p.links as { type: string; url: string }[])
              : [],
          }))}
        />
      </section>

      <div className="mt-12 flex items-center justify-between border-t border-foreground/10 pt-6">
        <Link href="/onboarding">
          <Button variant="ghost">返回总览</Button>
        </Link>
        <Link href="/onboarding/refine">
          <Button>下一步：AI 帮我补充</Button>
        </Link>
      </div>
    </div>
  );
}

function extractAttachments(basics: unknown): Attachment[] {
  if (!basics || typeof basics !== 'object') return [];
  const a = (basics as { attachments?: unknown }).attachments;
  if (!Array.isArray(a)) return [];
  return a.filter(
    (x): x is Attachment =>
      !!x &&
      typeof x === 'object' &&
      typeof (x as Attachment).url === 'string' &&
      typeof (x as Attachment).kind === 'string',
  );
}
