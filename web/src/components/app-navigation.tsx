'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { signOut } from '@/actions/auth';
import { Button } from '@/components/ui/button';
import { ThemeToggle } from '@/components/theme-toggle';
import { cn } from '@/lib/utils/cn';

function NavItem({
  href,
  enabled,
  active,
  title,
  accent,
  children,
}: {
  href: string;
  enabled: boolean;
  active: boolean;
  title?: string;
  /** 顶栏高亮入口（如「粘贴 JD」） */
  accent?: boolean;
  children: React.ReactNode;
}) {
  if (!enabled) {
    return (
      <span
        className="cursor-not-allowed rounded-md px-2.5 py-1.5 text-sm text-foreground/30"
        title="完成引导后解锁"
      >
        {children}
      </span>
    );
  }
  return (
    <Link
      href={href}
      title={title}
      className={cn(
        'rounded-md px-2.5 py-1.5 text-sm font-medium transition-colors',
        active
          ? accent
            ? 'border border-amber-500/50 bg-amber-500/15 text-foreground ring-1 ring-amber-500/25 dark:border-amber-400/45 dark:bg-amber-400/15 dark:ring-amber-400/20'
            : 'bg-foreground/12 text-foreground'
          : accent
            ? 'border border-amber-500/40 bg-amber-500/10 text-foreground/90 hover:bg-amber-500/16 dark:border-amber-400/35 dark:bg-amber-400/10 dark:hover:bg-amber-400/16'
            : 'text-foreground/70 hover:bg-foreground/8 hover:text-foreground',
      )}
    >
      {children}
    </Link>
  );
}

export function AppNavigation({
  userEmail,
  onboardingComplete,
}: {
  userEmail: string;
  onboardingComplete: boolean;
}) {
  const pathname = usePathname() || '';

  const isHome = pathname === '/home';
  const isResumes = pathname.startsWith('/resumes');
  const isPasteJd = pathname.startsWith('/jobs/paste');
  const isJobs = pathname.startsWith('/jobs') && !isPasteJd;
  const isApplications = pathname.startsWith('/applications');

  return (
    <nav className="border-b border-foreground/10 bg-background/80 backdrop-blur-sm">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-y-2 px-6 py-3">
        <div className="flex flex-wrap items-center gap-1 sm:gap-2">
          <Link
            href="/home"
            className={cn(
              'mr-1 rounded-md px-2.5 py-1.5 text-sm font-semibold tracking-tight transition-colors',
              isHome
                ? 'bg-foreground/12 text-foreground'
                : 'text-foreground/70 hover:bg-foreground/8 hover:text-foreground',
            )}
            title={
              onboardingComplete
                ? '首页 · 按公司投递进度'
                : '首页（完成引导后可解锁全部导航）'
            }
          >
            ResumeVibe
          </Link>
          {!onboardingComplete && (
            <Link
              href="/jobs"
              className="rounded-md px-2.5 py-1.5 text-sm font-medium text-sky-700 hover:bg-sky-500/10 dark:text-sky-300"
              title="PRD 0.4：引导未完成时也可浏览岗位市场"
            >
              岗位市场
            </Link>
          )}
          <NavItem href="/jobs" enabled={onboardingComplete} active={isJobs} title="岗位市场">
            岗位市场
          </NavItem>
          <NavItem
            href="/resumes"
            enabled={onboardingComplete}
            active={isResumes}
            title="简历素材 + 生成简历"
          >
            我的简历
          </NavItem>
          <NavItem
            href="/applications"
            enabled={onboardingComplete}
            active={isApplications}
            title="投递与跟进看板"
          >
            投递简历
          </NavItem>
          <NavItem
            href="/jobs/paste"
            enabled={onboardingComplete}
            active={isPasteJd}
            accent
            title="粘贴站外 JD，入库后去生成简历"
          >
            粘贴 JD 生成简历
          </NavItem>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-sm text-foreground/60">
          {!onboardingComplete && (
            <span className="rounded-full bg-amber-500/15 px-2 py-0.5 text-xs text-amber-800 dark:text-amber-200">
              完成引导后解锁
            </span>
          )}
          <ThemeToggle />
          <span className="hidden max-w-[200px] truncate sm:inline">{userEmail}</span>
          <form action={signOut}>
            <Button variant="ghost" size="sm">
              退出
            </Button>
          </form>
        </div>
      </div>
    </nav>
  );
}
