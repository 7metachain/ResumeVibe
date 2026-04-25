import Link from 'next/link';
import { RefineClient } from './refine-client';
import { Button } from '@/components/ui/button';

export default function RefinePage() {
  return (
    <div className="mx-auto max-w-3xl px-6 py-10">
      <Link href="/onboarding" className="text-sm text-foreground/60 hover:text-foreground">
        ← 返回素材总览
      </Link>
      <h1 className="mt-4 text-3xl font-semibold">让 AI 帮你深挖素材</h1>
      <p className="mt-2 text-sm text-foreground/60">
        AI 会扫描你导入的素材，挑出最有价值的 5-8 个追问。补充后，简历定制质量能提升一档。
      </p>

      <div className="mt-8">
        <RefineClient />
      </div>

      <div className="mt-12 flex items-center justify-between border-t border-foreground/10 pt-6">
        <Link href="/onboarding/review">
          <Button variant="ghost">← 上一步：校对</Button>
        </Link>
        <Link href="/onboarding/intent">
          <Button>下一步：填写求职意图</Button>
        </Link>
      </div>
    </div>
  );
}
