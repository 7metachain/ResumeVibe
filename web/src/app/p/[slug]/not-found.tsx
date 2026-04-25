export default function NotFound() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background">
      <div className="text-center">
        <p className="text-sm uppercase tracking-widest text-foreground/40">404</p>
        <h1 className="mt-2 text-2xl font-semibold">这个作品集链接不存在或已撤回</h1>
      </div>
    </div>
  );
}
