import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import type { ResumeContent } from '@/types/database';

// Force the Node.js runtime — react-pdf depends on Node-only APIs (fontkit/PDFKit).
export const runtime = 'nodejs';
// PDF generation is blocking + CPU-bound; opt out of static optimization.
export const dynamic = 'force-dynamic';

export async function GET(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const lang = new URL(req.url).searchParams.get('lang');
  const locale = lang === 'en' ? 'en' : 'zh';
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return new NextResponse('Unauthorized', { status: 401 });

  const [{ data: resume }, { data: profile }] = await Promise.all([
    supabase
      .from('resumes')
      .select('content_jsonb')
      .eq('id', id)
      .eq('user_id', user.id)
      .maybeSingle(),
    supabase
      .from('profiles')
      .select('name,email,phone,headline,links')
      .eq('user_id', user.id)
      .maybeSingle(),
  ]);

  if (!resume) return new NextResponse('Not found', { status: 404 });

  // Lazy-load the renderer so the heavy react-pdf bundle isn't pulled into
  // every request — only when someone actually asks for a PDF.
  const { renderResumePdf } = await import('@/lib/pdf/render');
  const buffer = await renderResumePdf({
    content: resume.content_jsonb as ResumeContent,
    profile: {
      name: profile?.name ?? 'Resume',
      email: profile?.email ?? '',
      phone: profile?.phone ?? null,
      headline: profile?.headline ?? null,
      links: Array.isArray(profile?.links)
        ? (profile?.links as { type: string; url: string }[])
        : [],
    },
    locale,
  });

  const filename = `resume-${id.slice(0, 8)}${locale === 'en' ? '-en' : ''}.pdf`;
  return new NextResponse(new Uint8Array(buffer), {
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': `inline; filename="${filename}"`,
      'Cache-Control': 'private, no-cache',
    },
  });
}
