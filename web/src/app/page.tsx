import Link from 'next/link';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { Button } from '@/components/ui/button';
import { ThemeToggle } from '@/components/theme-toggle';

export default async function LandingPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (user) {
    redirect('/home');
  }

  return (
    <main className="min-h-screen">
      <nav className="mx-auto flex max-w-6xl items-center justify-between px-6 py-5">
        <span className="text-lg font-semibold tracking-tight">ResumeVibe</span>
        <div className="flex items-center gap-2">
          <ThemeToggle />
          <Link href="/login">
            <Button variant="ghost" size="sm">
              登录
            </Button>
          </Link>
        </div>
      </nav>

      <section className="mx-auto max-w-3xl px-6 pb-24 pt-20 text-center">
        <p className="text-sm font-medium tracking-wide text-foreground/50">ResumeVibe</p>
        <h1 className="mt-3 text-5xl font-semibold leading-tight tracking-tight">
          一份简历，
          <br />
          投万般岗位。
        </h1>
        <p className="mx-auto mt-6 max-w-xl text-lg text-foreground/65">
          上传简历，告诉我们你想投的方向，我们从 BOSS 抓取真实岗位，按每条 JD 的语境与重点定制简历和作品集，跳转一键投递。
        </p>

        <div className="mt-10 flex justify-center gap-3">
          <Link href="/login">
            <Button size="lg">免费试用</Button>
          </Link>
          <a href="#how-it-works">
            <Button variant="ghost" size="lg">
              看怎么用
            </Button>
          </a>
        </div>

        <p className="mt-6 text-xs text-foreground/45">
          上传 PDF 即可体验，无需注册。保存或分享时再登录。
        </p>
      </section>

      <section id="how-it-works" className="mx-auto max-w-5xl px-6 pb-32">
        <h2 className="text-center text-3xl font-semibold">三步跑通整个求职</h2>
        <div className="mt-12 grid gap-6 md:grid-cols-3">
          <Step
            n="1"
            title="素材入库"
            desc="上传旧简历，AI 自动解析。再花 3 分钟回答几个问题，我们把你的项目挖深。"
          />
          <Step
            n="2"
            title="选岗位 + 生成"
            desc="在岗位市场搜索 BOSS 真实岗位，一键按这条 JD 生成定制简历和作品集网页。"
          />
          <Step
            n="3"
            title="跳转投递 + 追踪"
            desc="复制定制招呼语，跳回 BOSS 用自己账号投递。回来标记状态，首页按公司汇总投递进度。"
          />
        </div>
      </section>
    </main>
  );
}

function Step({ n, title, desc }: { n: string; title: string; desc: string }) {
  return (
    <div className="rounded-xl border border-foreground/10 p-6">
      <div className="mb-3 inline-flex h-8 w-8 items-center justify-center rounded-full bg-foreground/10 text-sm font-semibold">
        {n}
      </div>
      <h3 className="text-lg font-semibold">{title}</h3>
      <p className="mt-2 text-sm text-foreground/65">{desc}</p>
    </div>
  );
}
