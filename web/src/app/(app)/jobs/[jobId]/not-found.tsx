import Link from 'next/link';
import { Card, CardDescription, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';

export default function NotFound() {
  return (
    <div className="mx-auto max-w-2xl px-6 py-16">
      <Card className="text-center">
        <CardTitle>这个岗位不存在或已下线</CardTitle>
        <CardDescription>可能链接复制错了，或岗位已被招聘方关闭。</CardDescription>
        <div className="mt-4">
          <Link href="/jobs">
            <Button>回到岗位列表</Button>
          </Link>
        </div>
      </Card>
    </div>
  );
}
