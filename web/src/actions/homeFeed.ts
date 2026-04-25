'use server';

import { createClient } from '@/lib/supabase/server';

export async function getHomeStats(): Promise<{
  resumes: number;
  applications: number;
  interviewing: number;
  offers: number;
}> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return { resumes: 0, applications: 0, interviewing: 0, offers: 0 };
  }

  const [
    { count: resumesCount },
    { count: appsCount },
    { count: interviewCount },
    { count: offerCount },
  ] = await Promise.all([
    supabase.from('resumes').select('id', { count: 'exact', head: true }).eq('user_id', user.id),
    supabase.from('applications').select('id', { count: 'exact', head: true }).eq('user_id', user.id),
    supabase
      .from('applications')
      .select('id', { count: 'exact', head: true })
      .eq('user_id', user.id)
      .in('status', ['chatting', 'interview_1', 'interview_2', 'interview_final']),
    supabase.from('applications').select('id', { count: 'exact', head: true }).eq('user_id', user.id).eq('status', 'offer'),
  ]);

  return {
    resumes: resumesCount ?? 0,
    applications: appsCount ?? 0,
    interviewing: interviewCount ?? 0,
    offers: offerCount ?? 0,
  };
}
