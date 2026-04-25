import Link from 'next/link';
import { Card, CardDescription, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';

export default function NotFound() {
  return (
    <div className="mx-auto max-w-2xl px-6 py-16">
      <Card className="text-center">
        <CardTitle>这条投递不存在或已被删除</CardTitle>
        <CardDescription>可能链接复制错了，或你已经删除过它。</CardDescription>
        <div className="mt-4">
          <Link href="/applications">
            <Button>回到投递简历</Button>
          </Link>
        </div>
      </Card>
    </div>
  );
}
