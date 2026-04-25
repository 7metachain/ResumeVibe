'use server';

/**
 * Resume-import server actions.
 *
 * Flow (Sprint 2 onboarding):
 *   1. uploadAndParseResume(formData)     -> PDF -> text -> LLM parse
 *   2. importParsedResume(parsed)         -> upsert profile, replace experiences/projects
 *
 * Why two steps instead of one?
 *   - The user reviews the LLM output BEFORE we touch their database.
 *     This is the "校对页" mandated by docs/llm-prompts.md (anti-hallucination).
 *   - The parsed payload travels through the client as a hidden form field;
 *     keeping it stateless avoids needing a "draft_resume" table.
 */

import { revalidatePath } from 'next/cache';
import { createClient } from '@/lib/supabase/server';
import { extractPdfText } from '@/lib/pdf/extract';
import { runPrompt } from '@/lib/llm/run';
import { ok, err, type Result } from '@/lib/utils/result';
import type { ParseResumeOutput } from '@/lib/llm/prompts/parseResume';

export type ParsedResume = ParseResumeOutput;

export async function uploadAndParseResume(
  formData: FormData,
): Promise<Result<{ parsed: ParsedResume; pages: number }>> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return err('未登录');

  const file = formData.get('file');
  if (!(file instanceof File)) return err('请上传 PDF 文件');
  if (file.type && file.type !== 'application/pdf') {
    return err('只支持 PDF 格式');
  }

  let pdf: Awaited<ReturnType<typeof extractPdfText>>;
  try {
    pdf = await extractPdfText(file);
  } catch (e) {
    return err(e instanceof Error ? e.message : '解析 PDF 失败');
  }

  const llm = await runPrompt('parseResume', { pdfText: pdf.text });
  if (!llm.ok) return err(llm.error);

  return ok({ parsed: llm.data as ParsedResume, pages: pdf.pages });
}

export async function importParsedResume(
  parsed: ParsedResume,
): Promise<Result<{ experiences: number; projects: number }>> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return err('未登录');

  // 1) Upsert profile (name/headline/phone/links). Merge basics_jsonb so attachments /
  //    other keys survive; drop refinements_cache — material replaced.
  const { data: existingProf } = await supabase
    .from('profiles')
    .select('basics_jsonb')
    .eq('user_id', user.id)
    .maybeSingle();
  const prevBasics =
    existingProf?.basics_jsonb && typeof existingProf.basics_jsonb === 'object'
      ? { ...(existingProf.basics_jsonb as Record<string, unknown>) }
      : {};
  delete prevBasics.refinements_cache;
  delete prevBasics.job_direction_recs_cache;
  const mergedBasics = {
    ...prevBasics,
    skills: parsed.skills,
    education: parsed.education,
  };

  const { error: profileErr } = await supabase
    .from('profiles')
    .update({
      name: parsed.basics.name || null,
      headline: parsed.basics.headline || null,
      phone: parsed.basics.phone || null,
      links: parsed.basics.links ?? [],
      basics_jsonb: mergedBasics,
    })
    .eq('user_id', user.id);
  if (profileErr) return err(`保存基础信息失败：${profileErr.message}`);

  // 2) Replace experiences. We DROP-and-REINSERT here because:
  //    - Onboarding is a one-shot import; user hasn't curated by hand yet.
  //    - Avoids a fragile diff/merge on a list with no stable IDs from the LLM.
  //    Once the user is past onboarding, edits go through update*/delete* actions.
  await supabase.from('experiences').delete().eq('user_id', user.id);
  if (parsed.experiences.length) {
    const rows = parsed.experiences.map((e, i) => ({
      user_id: user.id,
      title: e.title || '未命名',
      company: e.company || '未命名',
      start_date: emptyToNull(e.start_date),
      end_date: emptyToNull(e.end_date),
      bullets: e.bullets ?? [],
      tags: [],
      display_order: i,
    }));
    const { error } = await supabase.from('experiences').insert(rows);
    if (error) return err(`保存经历失败：${error.message}`);
  }

  // 3) Same for projects.
  await supabase.from('projects').delete().eq('user_id', user.id);
  if (parsed.projects.length) {
    const rows = parsed.projects.map((p, i) => ({
      user_id: user.id,
      title: p.title || '未命名',
      summary: p.summary || null,
      role: p.role || null,
      tech: p.tech ?? [],
      links: p.links ?? [],
      media: [],
      tags: [],
      display_order: i,
    }));
    const { error } = await supabase.from('projects').insert(rows);
    if (error) return err(`保存项目失败：${error.message}`);
  }

  revalidatePath('/onboarding');
  revalidatePath('/resumes');
  revalidatePath('/');
  revalidatePath('/home');
  return ok({ experiences: parsed.experiences.length, projects: parsed.projects.length });
}

function emptyToNull(s: string | null | undefined): string | null {
  if (!s || !s.trim()) return null;
  // Postgres `date` columns reject 'YYYY-MM'; pad to 'YYYY-MM-01'.
  return /^\d{4}-\d{2}$/.test(s) ? `${s}-01` : s;
}
