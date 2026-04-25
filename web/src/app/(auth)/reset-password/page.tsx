import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { ResetPasswordForm } from './reset-form';

export default async function ResetPasswordPage() {
  // The user must arrive here from the magic recovery link, which leaves them
  // with a session cookie. Without one, push back to /login so they request
  // a new reset email.
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login?error=reset-expired');

  return (
    <main className="mx-auto flex min-h-screen max-w-md items-center px-6">
      <div className="w-full">
        <h1 className="text-3xl font-semibold tracking-tight">设置新密码</h1>
        <p className="mt-2 text-sm text-foreground/60">
          为 <strong>{user.email}</strong> 设置一个新密码。
        </p>

        <div className="mt-8">
          <ResetPasswordForm />
        </div>
      </div>
    </main>
  );
}
