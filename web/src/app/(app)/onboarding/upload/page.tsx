import Link from 'next/link';
import { UploadResumeForm } from './upload-form';

export default function UploadPage() {
  return (
    <div className="mx-auto max-w-2xl px-6 py-10">
      <Link
        href="/onboarding"
        className="text-sm text-foreground/60 hover:text-foreground"
      >
        ← 返回素材总览
      </Link>
      <h1 className="mt-4 text-3xl font-semibold">导入简历</h1>
      <p className="mt-2 text-sm text-foreground/60">
        上传 PDF 简历，AI 帮你自动整理成结构化素材库。整个过程约 10-30 秒。
      </p>

      <div className="mt-8">
        <UploadResumeForm />
      </div>

      <div className="mt-8 rounded-lg border border-foreground/10 p-4 text-xs text-foreground/60">
        <p className="font-medium text-foreground/80">解析失败怎么办？</p>
        <ul className="mt-2 list-disc pl-5 space-y-1">
          <li>扫描件 / 图片版简历无法识别 — 请改为手动添加</li>
          <li>过于花哨的排版（多栏 / 图标）可能丢失部分内容</li>
          <li>解析后你会看到校对页，可以补全任何缺失项</li>
        </ul>
        <Link
          href="/onboarding/review"
          className="mt-3 inline-block text-foreground/80 underline underline-offset-2 hover:text-foreground"
        >
          跳过上传，直接手动添加 →
        </Link>
      </div>
    </div>
  );
}
