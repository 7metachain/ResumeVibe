import { redirect } from 'next/navigation';

/** 看板已并入首页；保留路由避免旧链接 404。 */
export default function DashboardRedirectPage() {
  redirect('/');
}
