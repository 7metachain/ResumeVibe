import Link from 'next/link';
import { cn } from '@/lib/utils/cn';

export function ResumeHubTabs({ active }: { active: 'materials' | 'manage' }) {
  const base =
    'inline-flex items-center rounded-md px-3 py-2 text-sm font-medium transition-colors';
  const on = 'bg-foreground/12 text-foreground ring-1 ring-foreground/15';
  const off = 'text-foreground/60 hover:bg-foreground/6 hover:text-foreground';

  return (
    <nav className="mt-6 flex flex-wrap gap-2" aria-label="我的简历子页面">
      <Link href="/resumes" className={cn(base, active === 'manage' ? on : off)} aria-current={active === 'manage' ? 'page' : undefined}>
        生成简历
      </Link>
      <Link
        href="/resumes?tab=materials"
        className={cn(base, active === 'materials' ? on : off)}
        aria-current={active === 'materials' ? 'page' : undefined}
      >
        简历素材
      </Link>
    </nav>
  );
}
