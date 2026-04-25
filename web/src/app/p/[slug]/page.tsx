import { notFound } from 'next/navigation';
import type { Metadata } from 'next';
import { getPortfolioBySlug, type PublicProject } from '@/actions/portfolio';
import { Badge } from '@/components/ui/badge';
import type { ResumeContent } from '@/types/database';

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const data = await getPortfolioBySlug(slug);
  if (!data) return { title: 'Not found' };
  const name = data.profile?.name ?? 'Portfolio';
  const headline = data.portfolio.headline ?? data.profile?.headline ?? '';
  return {
    title: `${name} · 作品集`,
    description: headline,
    openGraph: {
      title: `${name} · 作品集`,
      description: headline,
      type: 'profile',
    },
    robots: { index: false, follow: false }, // private link, don't surface in search
  };
}

export default async function PortfolioPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const data = await getPortfolioBySlug(slug);
  if (!data || !data.resume) notFound();

  const { portfolio, resume, profile, projects } = data;
  const content = resume.content_jsonb as ResumeContent;
  const displayHeadline = portfolio.headline ?? profile?.headline ?? content.headline;
  const links = Array.isArray(profile?.links)
    ? (profile?.links as { type: string; url: string }[])
    : [];

  return (
    <div className="min-h-screen bg-background text-foreground">
      <main className="mx-auto max-w-3xl px-6 py-16">
        <header className="border-b border-foreground/10 pb-10">
          <h1 className="text-4xl font-semibold tracking-tight">
            {profile?.name ?? '作品集'}
          </h1>
          {displayHeadline && (
            <p className="mt-3 text-lg text-foreground/75">{displayHeadline}</p>
          )}
          {links.length > 0 && (
            <div className="mt-4 flex flex-wrap gap-3 text-sm text-foreground/60">
              {links.map((l) => (
                <a
                  key={l.url}
                  href={l.url}
                  target="_blank"
                  rel="noreferrer"
                  className="underline underline-offset-2 hover:text-foreground"
                >
                  {l.type || l.url.replace(/^https?:\/\//, '').slice(0, 30)}
                </a>
              ))}
            </div>
          )}
        </header>

        {portfolio.theme === 'cards' && projects.length > 0 ? (
          <ProjectGrid projects={projects} />
        ) : (
          <ResumeView content={content} projects={projects} />
        )}

        <footer className="mt-16 border-t border-foreground/10 pt-6 text-center text-xs text-foreground/40">
          通过 <span className="font-medium">ResumeVibe</span> 生成 · 浏览量{' '}
          {portfolio.view_count + 1}
        </footer>
      </main>
    </div>
  );
}

function ResumeView({
  content,
  projects,
}: {
  content: ResumeContent;
  projects: PublicProject[];
}) {
  return (
    <div className="space-y-10 pt-10">
      {(content.sections ?? [])
        .filter((s) => s.type === 'experience' || s.type === 'project')
        .map((section, i) => (
          <section key={i}>
            <h2 className="text-sm font-semibold uppercase tracking-widest text-foreground/50">
              {section.type === 'experience' ? '工作经历' : '项目'}
            </h2>
            {section.title && <h3 className="mt-3 text-xl font-medium">{section.title}</h3>}
            <ul className="mt-3 space-y-2">
              {section.bullets.map((b) => (
                <li key={b.id} className="flex gap-2 text-foreground/80">
                  <span className="text-foreground/40">·</span>
                  <span>{b.text}</span>
                </li>
              ))}
            </ul>
          </section>
        ))}

      {projects.length > 0 && (
        <section>
          <h2 className="text-sm font-semibold uppercase tracking-widest text-foreground/50">
            精选项目
          </h2>
          <div className="mt-4 space-y-6">
            {projects.map((p) => (
              <div key={p.id}>
                <h3 className="text-lg font-medium">{p.title}</h3>
                {p.role && <p className="mt-1 text-sm text-foreground/60">{p.role}</p>}
                {p.summary && (
                  <p className="mt-2 leading-relaxed text-foreground/80">{p.summary}</p>
                )}
                {p.tech?.length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-1">
                    {p.tech.map((t) => (
                      <Badge key={t}>{t}</Badge>
                    ))}
                  </div>
                )}
                {p.links?.length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-3 text-sm text-foreground/60">
                    {p.links.map((l) => (
                      <a
                        key={l.url}
                        href={l.url}
                        target="_blank"
                        rel="noreferrer"
                        className="underline underline-offset-2 hover:text-foreground"
                      >
                        {l.type || '链接'}
                      </a>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

function ProjectGrid({ projects }: { projects: PublicProject[] }) {
  return (
    <section className="pt-10">
      <h2 className="text-sm font-semibold uppercase tracking-widest text-foreground/50">
        项目作品集
      </h2>
      <div className="mt-6 grid gap-4 md:grid-cols-2">
        {projects.map((p) => (
          <article
            key={p.id}
            className="rounded-xl border border-foreground/10 p-5 transition-colors hover:border-foreground/30"
          >
            <h3 className="text-base font-semibold">{p.title}</h3>
            {p.role && <p className="mt-1 text-xs text-foreground/50">{p.role}</p>}
            {p.summary && (
              <p className="mt-3 text-sm leading-relaxed text-foreground/80">{p.summary}</p>
            )}
            {p.tech?.length > 0 && (
              <div className="mt-3 flex flex-wrap gap-1">
                {p.tech.map((t) => (
                  <Badge key={t}>{t}</Badge>
                ))}
              </div>
            )}
            {p.links?.length > 0 && (
              <div className="mt-3 flex flex-wrap gap-2 text-sm">
                {p.links.map((l) => (
                  <a
                    key={l.url}
                    href={l.url}
                    target="_blank"
                    rel="noreferrer"
                    className="text-foreground/70 underline underline-offset-2 hover:text-foreground"
                  >
                    {l.type || '查看'}
                  </a>
                ))}
              </div>
            )}
          </article>
        ))}
      </div>
    </section>
  );
}
