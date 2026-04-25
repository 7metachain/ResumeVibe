import Link from 'next/link';
import { ResumeHubTabs } from '@/components/resume-hub-tabs';
import { ManageResumesTab } from './manage-tab';
import { MaterialsResumeTab } from './materials-tab';

interface SearchParams {
  tab?: string;
}

export default async function ResumesPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const sp = await searchParams;
  /** 默认「生成简历」；仅显式 tab=materials 时进入简历素材。 */
  const tab = sp.tab === 'materials' ? 'materials' : 'manage';

  return (
    <div className="mx-auto max-w-4xl px-6 py-10">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">我的简历</h1>
          <p className="mt-2 text-sm text-foreground/60">
            默认打开<strong className="text-foreground/80">生成简历</strong>（按公司分组与待投 JD）；「简历素材」用于经历、项目、意图与
            AI 建议。
          </p>
        </div>
        <Link
          href="/applications"
          className="shrink-0 rounded-md border border-foreground/15 px-3 py-2 text-sm font-medium text-foreground/80 hover:bg-foreground/5"
        >
          投递简历
        </Link>
      </div>

      <ResumeHubTabs active={tab} />

      {tab === 'materials' ? <MaterialsResumeTab /> : <ManageResumesTab />}
    </div>
  );
}
