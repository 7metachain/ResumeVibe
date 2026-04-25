import Link from 'next/link';
import { PasteJobForm } from './paste-form';

export default function PastePage() {
  return (
    <div className="mx-auto max-w-2xl px-6 py-10">
      <h1 className="sr-only">粘贴 JD 生成简历</h1>
      <Link href="/jobs" className="text-sm text-foreground/60 hover:text-foreground">
        ← 返回岗位列表
      </Link>
      <h2 className="mt-6 text-2xl font-semibold">粘贴 JD 生成简历</h2>
      <p className="mt-2 text-sm text-foreground/60">
        PRD 5.1：只需粘贴 JD 全文即可入库；公司、城市、薪资可之后在 ResumeVibe 首页的简历一览中点「补充 / 核对」完善。
      </p>

      <div className="mt-8">
        <PasteJobForm />
      </div>
    </div>
  );
}
