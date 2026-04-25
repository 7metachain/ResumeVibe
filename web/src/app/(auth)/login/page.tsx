import { LoginForm } from './login-form';

export default function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  return (
    <main className="mx-auto flex min-h-screen max-w-md items-center px-6">
      <div className="w-full">
        <h1 className="text-3xl font-semibold tracking-tight">欢迎</h1>
        <p className="mt-2 text-sm text-foreground/60">
          注册时设置用户名与密码；登录可用用户名或邮箱。忘记密码请用注册邮箱收取重置链接。
        </p>

        <div className="mt-8">
          <LoginForm searchParams={searchParams} />
        </div>

        <p className="mt-6 text-xs text-foreground/50">
          继续即代表你同意我们的服务条款和隐私政策。你的简历数据仅你可见。
        </p>
      </div>
    </main>
  );
}
