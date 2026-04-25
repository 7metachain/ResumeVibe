import { redirect } from 'next/navigation';

/** 「我的素材」已并入「我的简历 → 简历素材」Tab。 */
export default function MaterialsRedirectPage() {
  redirect('/resumes?tab=materials');
}
