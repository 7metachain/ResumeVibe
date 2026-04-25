import Link from 'next/link';
import type { JobRecsCachePayload } from '@/lib/job-recs-cache';
import { RecommendationGrid } from '@/components/recommendations/recommendation-cards';

export function LlmDirectionsSidebar({
  cache,
  savedJobIds,
}: {
  cache: JobRecsCachePayload;
  savedJobIds: Set<string>;
}) {
  const keywordSet = new Set<string>();
  for (const r of cache.recommendations) {
    for (const k of r.suggested_keywords) {
      if (k.trim()) keywordSet.add(k.trim());
    }
  }
  const keywords = Array.from(keywordSet).slice(0, 12);

  return (
    <section className="space-y-3 rounded-xl border border-foreground/10 bg-foreground/[0.02] p-4">
      <h2 className="text-sm font-semibold text-foreground/90">岗位池 AI 推荐</h2>
      <p className="text-xs leading-relaxed text-foreground/55">
        以下为岗位市场中真实在库的 JD，结合你在「素材 / 求职意图」里保存的信息生成；点标题看全文，卡片上可「加入待投」汇总到左侧。也可用下方关键词在右侧搜索更多。
      </p>
      <p className="text-[10px] text-foreground/35">
        更新于 {new Date(cache.cached_at).toLocaleString('zh-CN')}
      </p>
      <RecommendationGrid
        items={cache.recommendations}
        className="grid-cols-1 gap-2"
        savedJobIdSet={savedJobIds}
      />
      {keywords.length > 0 && (
        <div>
          <p className="mb-2 text-[10px] font-medium uppercase tracking-wide text-foreground/40">
            快捷搜索
          </p>
          <div className="flex flex-wrap gap-1.5">
            {keywords.map((k) => (
              <Link
                key={k}
                href={`/jobs?q=${encodeURIComponent(k)}`}
                className="rounded-full border border-foreground/15 bg-foreground/[0.04] px-2.5 py-1 text-xs text-foreground/75 hover:border-foreground/30 hover:text-foreground"
              >
                {k}
              </Link>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
