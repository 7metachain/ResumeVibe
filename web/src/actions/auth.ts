'use server';

import { redirect } from 'next/navigation';
import { z } from 'zod';
import { createClient, createServiceClient } from '@/lib/supabase/server';
import { publicEnv } from '@/lib/env';
import { ok, err, type Result } from '@/lib/utils/result';

// ─── Validation ───────────────────────────────────────────────

const emailSchema = z.string().trim().toLowerCase().email('请输入有效的邮箱地址');
// Per Q4 decision: ≥8 chars, must contain at least one digit. We keep it
// permissive (no special-char requirement) to avoid friction; Supabase also
// enforces its own minimum on the auth server.
const passwordSchema = z
  .string()
  .min(8, '密码至少 8 位')
  .max(72, '密码不能超过 72 位') // bcrypt limit on Supabase auth
  .regex(/\d/, '密码需要包含至少一个数字');

const usernameSchema = z
  .string()
  .trim()
  .min(3, '用户名至少 3 个字符')
  .max(20, '用户名不能超过 20 个字符')
  .regex(/^[a-zA-Z][a-zA-Z0-9_]*$/, '用户名以字母开头，仅允许字母、数字、下划线')
  .transform((s) => s.toLowerCase());

const signUpInputSchema = z.object({
  email: emailSchema,
  password: passwordSchema,
  login_username: usernameSchema,
});

const signInSchema = z.object({
  account: z.string().trim().min(1, '请输入账号'),
  password: z.string().min(1, '请输入密码'),
});

/** Supabase built-in SMTP caps sign-up / reset emails hard (often ~3/hour on free tier). */
function isAuthEmailRateLimited(error: { status?: number; message?: string }): boolean {
  const m = (error.message ?? '').toLowerCase();
  return (
    error.status === 429 ||
    m.includes('rate limit') ||
    m.includes('too many emails') ||
    m.includes('email rate limit')
  );
}

const emailRateLimitHint =
  'Supabase 内置邮件已达限额（免费层通常约每小时 3 封）。请在 Dashboard → Authentication → Sign in / Providers → Email 关闭「Confirm email」，或为项目配置自定义 SMTP（如 Resend）；也可约 1 小时后再试。';

const emailSignupsDisabledHint =
  '当前 Supabase 项目关闭了「邮箱注册」。请在 Dashboard → Authentication → Providers → Email 打开「Enable Email Signup」；并到 Authentication → Settings 确认未勾选「Disable new user sign up」（若有）。';

async function resolveAccountToEmail(account: string): Promise<Result<string>> {
  const trimmed = account.trim();
  const asEmail = emailSchema.safeParse(trimmed);
  if (asEmail.success) return ok(asEmail.data);

  const asUser = usernameSchema.safeParse(trimmed);
  if (!asUser.success) return err('请输入有效的邮箱或用户名');

  const svc = createServiceClient();
  const { data, error } = await svc
    .from('profiles')
    .select('email')
    .eq('login_username', asUser.data)
    .maybeSingle();
  if (error) return err(`登录失败：${error.message}`);
  if (!data?.email) return err('账号或密码错误');
  return ok(data.email);
}

// ─── Sign up ──────────────────────────────────────────────────

export async function signUpWithPassword(
  input: unknown,
): Promise<Result<{ requiresConfirmation: boolean }>> {
  const parsed = signUpInputSchema.safeParse(input);
  if (!parsed.success) return err(parsed.error.issues[0]?.message ?? '输入不合法');

  const svc = createServiceClient();
  const { data: taken } = await svc
    .from('profiles')
    .select('user_id')
    .eq('login_username', parsed.data.login_username)
    .maybeSingle();
  if (taken) return err('该用户名已被占用');

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({
    email: parsed.data.email,
    password: parsed.data.password,
    options: {
      emailRedirectTo: `${publicEnv.NEXT_PUBLIC_APP_URL}/auth/callback`,
    },
  });
  if (error) {
    // Supabase's "User already registered" surfaces as 422; rephrase for users.
    if (error.message.toLowerCase().includes('already')) {
      return err('该邮箱已注册，请直接登录');
    }
    if (isAuthEmailRateLimited(error)) {
      return err(emailRateLimitHint);
    }
    if (error.message.toLowerCase().includes('signups are disabled')) {
      return err(emailSignupsDisabledHint);
    }
    return err(`注册失败：${error.message}`);
  }

  const userId = data.user?.id;
  if (!userId) return err('注册失败：未创建用户，请重试');

  const { error: profileErr } = await svc
    .from('profiles')
    .update({ login_username: parsed.data.login_username })
    .eq('user_id', userId);
  if (profileErr) {
    if (profileErr.code === '23505' || profileErr.message.toLowerCase().includes('unique')) {
      return err('该用户名已被占用');
    }
    return err(`注册失败：无法绑定用户名（${profileErr.message}）`);
  }

  // When email confirmation is OFF in Supabase Auth settings, signUp returns
  // a session immediately and the user is logged in. When ON, session is null
  // and we tell the user to check their inbox.
  return ok({ requiresConfirmation: !data.session });
}

// ─── Sign in ──────────────────────────────────────────────────

export async function signInWithPassword(input: unknown): Promise<Result<{ ok: true }>> {
  const parsed = signInSchema.safeParse(input);
  if (!parsed.success) return err(parsed.error.issues[0]?.message ?? '输入不合法');

  const emailRes = await resolveAccountToEmail(parsed.data.account);
  if (!emailRes.ok) return emailRes;

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({
    email: emailRes.data,
    password: parsed.data.password,
  });
  if (error) {
    // 400 "Invalid login credentials" — don't disclose which field was wrong.
    if (error.status === 400) return err('账号或密码错误');
    return err(`登录失败：${error.message}`);
  }
  return ok({ ok: true });
}

// ─── Forgot password (Magic-Link backed) ──────────────────────
//
// Per Q2 decision: keep magic links ONLY for password reset (low frequency,
// won't trip the email rate limit in practice).

export async function requestPasswordReset(emailRaw: unknown): Promise<Result<{ sent: true }>> {
  const parsed = emailSchema.safeParse(emailRaw);
  if (!parsed.success) return err('请输入有效的邮箱地址');

  const supabase = await createClient();
  // Route via /auth/callback so the recovery `code` is exchanged for a session
  // before the user lands on the new-password form.
  const { error } = await supabase.auth.resetPasswordForEmail(parsed.data, {
    redirectTo: `${publicEnv.NEXT_PUBLIC_APP_URL}/auth/callback?next=/reset-password`,
  });
  if (error) {
    if (isAuthEmailRateLimited(error)) {
      return err(emailRateLimitHint);
    }
    return err(`发送失败：${error.message}`);
  }
  return ok({ sent: true });
}

const resetSchema = z.object({ password: passwordSchema });

export async function setNewPassword(input: unknown): Promise<Result<{ updated: true }>> {
  const parsed = resetSchema.safeParse(input);
  if (!parsed.success) return err(parsed.error.issues[0]?.message ?? '密码不合法');

  const supabase = await createClient();
  // The user is already logged in via the recovery flow (token cookie set by
  // /auth/callback). updateUser binds to the current session.
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user?.email) return err('会话已失效，请重新点击邮件中的重置链接');

  const { error } = await supabase.auth.updateUser({ password: parsed.data.password });
  if (error) return err(`重置失败：${error.message}`);

  // Supabase invalidates the recovery session after a password change, leaving
  // the cookies in a zombie state where every protected page redirects to /login
  // but the browser doesn't realize it. Sign the user out cleanly and let the
  // client re-login with the new password — guarantees clean cookies.
  await supabase.auth.signOut();
  return ok({ updated: true });
}

// ─── Magic Link (legacy; kept only for forgot-password flow) ──
//
// Direct magic-link login from the login page is removed since Supabase free
// tier sends only 3 emails/hour. resetPassword is enough as a recovery path.

export async function sendMagicLink(emailRaw: unknown): Promise<Result<{ sent: true }>> {
  // Thin wrapper kept for any callers we missed during the password migration.
  return requestPasswordReset(emailRaw);
}

// ─── Sign out ─────────────────────────────────────────────────

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect('/');
}
