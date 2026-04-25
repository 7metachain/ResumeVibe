import Link from 'next/link';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { getOnboardingState } from '@/lib/onboarding';
import { Card, CardDescription, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';

interface Step {
  num: number;
  title: string;
  description: string;
  href: string;
  done: boolean;
}

export default async function OnboardingPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const onboarding = await getOnboardingState(supabase, user.id);
  if (onboarding.complete) {
    redirect('/home');
  }

  const steps: Step[] = [
    {
      num: 1,
      title: '导入简历 / 添加素材',
      description: '上传 PDF 或手动填，AI 自动整理；可附加视频、Figma、作品集链接',
      href: '/onboarding/upload',
      done: onboarding.hasMaterial,
    },
    {
      num: 2,
      title: 'AI 帮你深挖素材',
      description: 'AI 主动追问最有价值的补充点（缺数字 / 工具 / 成果），让生成质量翻倍',
      href: '/onboarding/refine',
      done: onboarding.hasMaterial,
    },
    {
      num: 3,
      title: '设置求职意图',
      description: '告诉我们你想去哪、做什么，作为岗位池与推荐的依据',
      href: '/onboarding/intent',
      done: onboarding.hasIntent,
    },
    {
      num: 4,
      title: '推荐岗位（批量待投）',
      description: '基于意向推荐真实 JD，可一键加入待投；也可跳过，从顶部进入岗位市场',
      href: '/onboarding/recommendations',
      done: onboarding.hasRecommendationsOnboarding,
    },
  ];

  const completed = steps.filter((s) => s.done).length;

  return (
    <div className="mx-auto max-w-3xl px-6 py-10">
      <div className="flex items-baseline justify-between">
        <h1 className="text-3xl font-semibold">我的素材</h1>
        <span className="text-sm text-foreground/60">
          完成 {completed} / {steps.length}
        </span>
      </div>
      <p className="mt-2 text-sm text-foreground/60">
        素材库越饱满，简历定制越精准。一次构建，多岗位复用。
      </p>

      <div className="mt-8 space-y-4">
        {steps.map((s) => (
          <Card key={s.num} className="flex items-start gap-4">
            <div
              className={
                s.done
                  ? 'flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                  : 'flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-foreground/10 text-foreground/60'
              }
            >
              {s.done ? '✓' : s.num}
            </div>
            <div className="flex-1">
              <div className="flex items-center gap-2">
                <CardTitle className="text-base">{s.title}</CardTitle>
                {s.done && <Badge variant="success">已完成</Badge>}
              </div>
              <CardDescription>{s.description}</CardDescription>
            </div>
            <Link href={s.href}>
              <Button variant={s.done ? 'secondary' : 'primary'} size="sm">
                {s.done ? '修改' : '开始'}
              </Button>
            </Link>
          </Card>
        ))}
      </div>
    </div>
  );
}
