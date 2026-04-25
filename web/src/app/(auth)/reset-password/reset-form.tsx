'use client';

import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import { setNewPassword } from '@/actions/auth';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';

export function ResetPasswordForm() {
  const router = useRouter();
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (password !== confirm) {
      setError('两次输入的密码不一致');
      return;
    }
    startTransition(async () => {
      const r = await setNewPassword({ password });
      if (!r.ok) setError(r.error);
      // After signOut on the server, push to /login with a friendly notice
      // that the user can immediately log in with the new password.
      else router.push('/login?reset=ok');
    });
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <div className="space-y-1.5">
        <Label htmlFor="password">
          新密码
          <span className="ml-2 text-xs font-normal text-foreground/45">
            ≥ 8 位且包含数字
          </span>
        </Label>
        <Input
          id="password"
          type="password"
          required
          minLength={8}
          autoComplete="new-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="confirm">确认新密码</Label>
        <Input
          id="confirm"
          type="password"
          required
          minLength={8}
          autoComplete="new-password"
          value={confirm}
          onChange={(e) => setConfirm(e.target.value)}
        />
      </div>
      {error && <p className="text-sm text-red-600">{error}</p>}
      <Button type="submit" size="lg" loading={pending} className="w-full">
        保存新密码
      </Button>
    </form>
  );
}
