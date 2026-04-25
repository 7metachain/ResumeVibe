'use client';

import { useRouter } from 'next/navigation';
import { useState, useTransition, use } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  signInWithPassword,
  signUpWithPassword,
  requestPasswordReset,
} from '@/actions/auth';

type Mode = 'signin' | 'signup' | 'forgot';

export function LoginForm({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; reset?: string; error?: string }>;
}) {
  const params = use(searchParams);
  const router = useRouter();
  const [mode, setMode] = useState<Mode>('signin');
  const [account, setAccount] = useState('');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const initialInfo =
    params.reset === 'ok'
      ? '密码已重置，请用新密码登录'
      : params.error === 'reset-expired'
        ? '重置链接已失效，请重新申请'
        : null;
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(initialInfo);
  const [pending, startTransition] = useTransition();

  function clearMessages() {
    setError(null);
    setInfo(null);
  }

  function switchMode(next: Mode) {
    const prev = mode;
    setMode(next);
    clearMessages();
    setPassword('');
    setConfirmPassword('');
    if (prev === 'signup' && next !== 'signup') {
      setUsername('');
      setEmail('');
    }
  }

  function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    clearMessages();

    if (mode === 'signup' && password !== confirmPassword) {
      setError('两次输入的密码不一致');
      return;
    }

    startTransition(async () => {
      if (mode === 'signin') {
        const r = await signInWithPassword({ account, password });
        if (!r.ok) setError(r.error);
        else router.push(params.next ?? '/home');
        return;
      }
      if (mode === 'signup') {
        const r = await signUpWithPassword({ email, password, login_username: username });
        if (!r.ok) {
          setError(r.error);
          return;
        }
        if (r.data.requiresConfirmation) {
          setInfo('注册成功！请到邮箱点击确认链接后登录。');
          setMode('signin');
        } else {
          router.push(params.next ?? '/home');
        }
        return;
      }
      // forgot password
      const r = await requestPasswordReset(email);
      if (!r.ok) setError(r.error);
      else setInfo('重置链接已发送到邮箱，点击后即可设置新密码。');
    });
  }

  return (
    <div className="space-y-6">
      {mode !== 'forgot' && (
        <div className="grid grid-cols-2 gap-1 rounded-lg bg-foreground/5 p-1">
          <TabBtn active={mode === 'signin'} onClick={() => switchMode('signin')}>
            登录
          </TabBtn>
          <TabBtn active={mode === 'signup'} onClick={() => switchMode('signup')}>
            注册
          </TabBtn>
        </div>
      )}

      {mode === 'forgot' && (
        <button
          type="button"
          onClick={() => switchMode('signin')}
          className="text-sm text-foreground/60 hover:text-foreground"
        >
          ← 返回登录
        </button>
      )}

      <form onSubmit={onSubmit} className="space-y-4">
        {mode === 'signin' && (
          <div className="space-y-1.5">
            <Label htmlFor="account">账号</Label>
            <Input
              id="account"
              type="text"
              required
              autoComplete="username"
              placeholder="用户名或邮箱"
              value={account}
              onChange={(e) => setAccount(e.target.value)}
            />
          </div>
        )}

        {mode === 'signup' && (
          <>
            <div className="space-y-1.5">
              <Label htmlFor="username">用户名</Label>
              <Input
                id="username"
                type="text"
                required
                autoComplete="username"
                placeholder="字母开头，3–20 位，字母数字下划线"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="email">邮箱</Label>
              <Input
                id="email"
                type="email"
                required
                autoComplete="email"
                placeholder="用于找回密码与通知"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>
          </>
        )}

        {mode === 'forgot' && (
          <div className="space-y-1.5">
            <Label htmlFor="email">注册邮箱</Label>
            <Input
              id="email"
              type="email"
              required
              autoComplete="email"
              placeholder="you@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>
        )}

        {mode !== 'forgot' && (
          <div className="space-y-1.5">
            <Label htmlFor="password">
              密码
              {mode === 'signup' && (
                <span className="ml-2 text-xs font-normal text-foreground/45">
                  ≥ 8 位且包含数字
                </span>
              )}
            </Label>
            <Input
              id="password"
              type="password"
              required
              minLength={mode === 'signup' ? 8 : undefined}
              autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </div>
        )}

        {mode === 'signup' && (
          <div className="space-y-1.5">
            <Label htmlFor="confirm">确认密码</Label>
            <Input
              id="confirm"
              type="password"
              required
              minLength={8}
              autoComplete="new-password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
            />
          </div>
        )}

        {error && <p className="text-sm text-red-600">{error}</p>}
        {info && (
          <p className="rounded-md bg-emerald-500/10 p-3 text-sm text-emerald-700 dark:text-emerald-400">
            {info}
          </p>
        )}

        <Button type="submit" size="lg" loading={pending} className="w-full">
          {mode === 'signin' ? '登录' : mode === 'signup' ? '注册账号' : '发送重置链接'}
        </Button>

        {mode === 'signin' && (
          <button
            type="button"
            onClick={() => switchMode('forgot')}
            className="block w-full text-center text-xs text-foreground/55 hover:text-foreground"
          >
            忘记密码？
          </button>
        )}
      </form>
    </div>
  );
}

function TabBtn({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={
        active
          ? 'rounded-md bg-background px-3 py-2 text-sm font-medium shadow-sm'
          : 'rounded-md px-3 py-2 text-sm text-foreground/60 hover:text-foreground'
      }
    >
      {children}
    </button>
  );
}
