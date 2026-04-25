import type { Metadata } from 'next';
import './globals.css';
import { themeInitScript } from '@/components/theme-init-script';

export const metadata: Metadata = {
  title: 'ResumeVibe — 一份简历，投万般岗位',
  description:
    'ResumeVibe：按每条 JD 的语境与重点定制简历和动态作品集，结合 BOSS 真实岗位，生成、投递与进度一站完成。',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="zh-CN" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeInitScript() }} />
      </head>
      <body className="antialiased">{children}</body>
    </html>
  );
}
