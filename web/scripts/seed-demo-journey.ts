/**
 * Seeds a dedicated demo Auth user + full public/private graph for manual QA:
 * onboarding complete (经历/项目 + 意向)、岗位池 demo JD、待投、分组、简历、投递多状态、公司时间线、作品集。
 *
 * Requires Service Role (bypasses RLS). Do NOT run against production with a weak password.
 *
 * Usage (from web/):
 *   node --env-file=.env.local ./node_modules/tsx/dist/cli.mjs scripts/seed-demo-journey.ts
 *   npm run seed:demo
 *
 * Env:
 *   NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY (required)
 *   DEMO_SEED_EMAIL (default: demo-journey@ai-resume.invalid)
 *   DEMO_SEED_PASSWORD (default: DemoJourney2026!)
 *
 * Flags:
 *   --no-reset   If demo email already exists, abort instead of deleting and recreating.
 */

import { createClient } from '@supabase/supabase-js';
import { getDemoJobSeedRows } from '@/lib/demo-job-seeds-data';
import type { ResumeContent, StatusHistoryEntry } from '@/types/database';

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

const DEMO_EMAIL = process.env.DEMO_SEED_EMAIL ?? 'demo-journey@ai-resume.invalid';
const DEMO_PASSWORD = process.env.DEMO_SEED_PASSWORD ?? 'DemoJourney2026!';

const SEED_JOB_PREFIX = 'seed-demo-';

function die(msg: string): never {
  console.error(msg);
  process.exit(1);
}

function hasFlag(name: string): boolean {
  return process.argv.includes(name);
}

async function findUserIdByEmail(
  admin: ReturnType<typeof createClient>['auth']['admin'],
  email: string,
): Promise<string | null> {
  let page = 1;
  for (;;) {
    const { data, error } = await admin.listUsers({ page, perPage: 200 });
    if (error) throw error;
    const u = data.users.find((x) => x.email?.toLowerCase() === email.toLowerCase());
    if (u) return u.id;
    if (data.users.length < 200) return null;
    page += 1;
  }
}

function jobMap(rows: { id: string; source_id: string }[]): Map<string, string> {
  const m = new Map<string, string>();
  for (const r of rows) m.set(r.source_id, r.id);
  return m;
}

function resumeContent(expId: string, projId: string): ResumeContent {
  return {
    headline: '全栈工程师 · 演示简历',
    sections: [
      {
        type: 'experience',
        ref_id: expId,
        title: '演示科技 · 高级工程师',
        bullets: [
          {
            id: 'seed-b-1',
            text: '负责核心业务服务与可观测性建设，支撑日活数十万。',
            evidence_atom_ids: [],
          },
        ],
      },
      {
        type: 'project',
        ref_id: projId,
        title: '演示项目 · 求职助手',
        bullets: [
          {
            id: 'seed-b-2',
            text: 'Next.js + Supabase 全栈；简历生成与投递状态追踪。',
            evidence_atom_ids: [],
          },
        ],
      },
      {
        type: 'skill',
        ref_id: 'seed-skills',
        bullets: [{ id: 'seed-b-3', text: 'Go / TypeScript / PostgreSQL / Kubernetes', evidence_atom_ids: [] }],
      },
    ],
    evidence_map: {},
    selected_project_ids: [projId],
  };
}

async function main(): Promise<void> {
  if (!url || !serviceKey) {
    die('Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in environment.');
  }

  const reset = !hasFlag('--no-reset');
  const svc = createClient(url, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  const existingId = await findUserIdByEmail(svc.auth.admin, DEMO_EMAIL);
  if (existingId && reset) {
    const { error: delErr } = await svc.auth.admin.deleteUser(existingId);
    if (delErr) die(`Failed to delete existing demo user: ${delErr.message}`);
    console.log('Removed existing demo user:', DEMO_EMAIL);
  } else if (existingId && !reset) {
    die(`User already exists: ${DEMO_EMAIL}. Re-run with default (reset) or delete manually.`);
  }

  const { data: created, error: signErr } = await svc.auth.admin.createUser({
    email: DEMO_EMAIL,
    password: DEMO_PASSWORD,
    email_confirm: true,
    user_metadata: { name: '演示求职者' },
  });
  if (signErr || !created.user) die(`createUser failed: ${signErr?.message ?? 'no user'}`);
  const userId = created.user.id;
  console.log('Created user', userId, DEMO_EMAIL);

  const loginHandle = `demojourney_${userId.slice(0, 8)}`;
  const profileBase = {
    name: '演示求职者',
    headline: '全栈工程师 · 种子数据账号',
    phone: '13800138000',
    links: [{ type: 'github', url: 'https://github.com/example/demo' }],
    basics_jsonb: {
      skills: ['Go', 'TypeScript', 'PostgreSQL', 'Kubernetes'],
      education: [{ school: '演示大学', degree: '本科', major: '计算机', end: '2018' }],
    },
  };

  let loginUsernameSaved: string | null = loginHandle;
  let { error: profErr } = await svc
    .from('profiles')
    .update({ ...profileBase, login_username: loginHandle })
    .eq('user_id', userId);
  if (
    profErr &&
    (profErr.message.includes('login_username') || profErr.message.includes('schema cache'))
  ) {
    loginUsernameSaved = null;
    ({ error: profErr } = await svc.from('profiles').update(profileBase).eq('user_id', userId));
    console.warn('profiles: login_username skipped (column missing or cache); use email to sign in.');
  }
  if (profErr) {
    await svc.auth.admin.deleteUser(userId);
    die(`profiles update: ${profErr.message}`);
  }

  const { data: exps, error: expErr } = await svc
    .from('experiences')
    .insert([
      {
        user_id: userId,
        title: '高级工程师',
        company: '演示科技',
        start_date: '2021-03-01',
        end_date: null,
        bullets: ['主导微服务拆分与稳定性治理', '推动可观测性与成本优化'],
        tags: ['backend', 'k8s'],
        display_order: 0,
      },
      {
        user_id: userId,
        title: '软件工程师',
        company: '前司互联网',
        start_date: '2018-07-01',
        end_date: '2021-02-28',
        bullets: ['业务中台与数据平台建设'],
        tags: ['java'],
        display_order: 1,
      },
    ])
    .select('id');
  if (expErr || !exps?.[0]) die(`experiences: ${expErr?.message ?? 'no rows'}`);
  const expId = exps[0].id;

  const { data: proj, error: projErr } = await svc
    .from('projects')
    .insert({
      user_id: userId,
      title: 'ResumeVibe 演示项目',
      summary: '岗位市场、定制简历与投递追踪一体化演示。',
      role: 'Owner',
      tech: ['Next.js', 'Supabase', 'OpenAI'],
      links: [],
      media: [],
      tags: ['demo'],
      display_order: 0,
    })
    .select('id')
    .single();
  if (projErr || !proj?.id) die(`projects: ${projErr?.message ?? 'no row'}`);
  const projId = proj.id;

  await svc.from('project_atoms').insert({
    project_id: projId,
    dimension: 'outcome',
    raw_text: '将核心接口 P99 延迟降低约 40%（演示数据）。',
    metric: null,
    source_confidence: 0.9,
  });

  const { error: intentErr } = await svc.from('intents').upsert(
    {
      user_id: userId,
      target_roles: ['后端工程师', '全栈工程师'],
      target_cities: ['上海', '远程'],
      salary_min: 30000,
      salary_max: 60000,
      cross_tolerance: 'medium',
      exclude_companies: [],
      notes: '演示求职意向（种子脚本）',
    },
    { onConflict: 'user_id' },
  );
  if (intentErr) die(`intents: ${intentErr.message}`);

  const { error: jobUpErr } = await svc.from('jobs').upsert(getDemoJobSeedRows(), { onConflict: 'source,source_id' });
  if (jobUpErr) die(`jobs upsert: ${jobUpErr.message}`);

  const { data: jobRows, error: jobSelErr } = await svc
    .from('jobs')
    .select('id,source_id,company')
    .eq('source', 'manual')
    .like('source_id', `${SEED_JOB_PREFIX}%`);
  if (jobSelErr || !jobRows?.length) die(`jobs select: ${jobSelErr?.message ?? 'empty'}`);
  const jobs = jobMap(jobRows as { id: string; source_id: string }[]);

  const need = (sid: string) => {
    const id = jobs.get(sid);
    if (!id) die(`Missing job source_id: ${sid}`);
    return id;
  };

  const savedIds = [
    'seed-demo-demo-tech-backend',
    'seed-demo-demo-tech-fullstack',
    'seed-demo-web3-protocol-solidity',
    'seed-demo-lone-star-pm',
    'seed-demo-mockbank-java',
  ].map(need);

  const { error: savErr } = await svc.from('saved_apply_jobs').insert(
    savedIds.map((job_id) => ({ user_id: userId, job_id })),
  );
  if (savErr && !String(savErr.message).includes('duplicate')) die(`saved_apply_jobs: ${savErr.message}`);

  const jBackend = need('seed-demo-demo-tech-backend');
  const jFullstack = need('seed-demo-demo-tech-fullstack');

  const { data: group, error: gErr } = await svc
    .from('resume_jd_groups')
    .insert({
      user_id: userId,
      display_company: 'Demo科技',
      company_key: 'demo科技',
      strategy: 'mother_cluster',
    })
    .select('id')
    .single();
  if (gErr || !group?.id) die(`resume_jd_groups: ${gErr?.message ?? 'no row'}`);

  const { error: gjErr } = await svc.from('resume_jd_group_jobs').insert([
    { group_id: group.id, job_id: jBackend },
    { group_id: group.id, job_id: jFullstack },
  ]);
  if (gjErr) die(`resume_jd_group_jobs: ${gjErr.message}`);

  const content = resumeContent(expId, projId);
  const { data: resume, error: resErr } = await svc
    .from('resumes')
    .insert({
      user_id: userId,
      job_id: jBackend,
      jd_group_id: group.id,
      generation_kind: 'full',
      content_jsonb: content,
      jd_snapshot_jsonb: { seeded: true, title: '后端开发工程师', company: 'Demo科技' },
      evidence_map: {},
      user_overrides: {},
      version: 1,
      prompt_version: 'seed-demo',
    })
    .select('id')
    .single();
  if (resErr || !resume?.id) die(`resumes: ${resErr?.message ?? 'no row'}`);
  const resumeId = resume.id;

  const { error: rjlErr } = await svc.from('resume_job_links').insert([
    { resume_id: resumeId, job_id: jBackend },
    { resume_id: resumeId, job_id: jFullstack },
  ]);
  if (rjlErr && !String(rjlErr.message).includes('duplicate')) die(`resume_job_links: ${rjlErr.message}`);

  const now = new Date();
  const iso = (d: Date) => d.toISOString();
  const ago = (days: number) => iso(new Date(now.getTime() - 86400000 * days));

  const hist = (status: StatusHistoryEntry['status']): StatusHistoryEntry[] => [
    { status, at: iso(now), note: '演示数据' },
  ];

  const apps = [
    {
      user_id: userId,
      resume_id: resumeId,
      job_id: jBackend,
      status: 'applied' as const,
      applied_at: ago(5),
      status_history: hist('applied'),
      notes: '已投 Demo 后端',
    },
    {
      user_id: userId,
      resume_id: null,
      job_id: need('seed-demo-web3-protocol-solidity'),
      status: 'interview_1' as const,
      applied_at: ago(10),
      status_history: hist('interview_1'),
      notes: '一面准备中',
    },
    {
      user_id: userId,
      resume_id: null,
      job_id: need('seed-demo-mockbank-java'),
      status: 'offer' as const,
      applied_at: ago(20),
      status_history: hist('offer'),
      notes: '口头 Offer（演示）',
    },
    {
      user_id: userId,
      resume_id: null,
      job_id: need('seed-demo-lone-star-pm'),
      status: 'draft' as const,
      applied_at: null,
      status_history: [] as StatusHistoryEntry[],
      notes: '草稿：准备定制简历',
    },
    {
      user_id: userId,
      resume_id: null,
      job_id: need('seed-demo-cloudvendor-sre'),
      status: 'rejected' as const,
      applied_at: ago(14),
      status_history: hist('rejected'),
      notes: '简历挂（演示）',
    },
  ];

  const { error: appErr } = await svc.from('applications').insert(apps);
  if (appErr) die(`applications: ${appErr.message}`);

  const slug = `demojourney-${userId.replace(/-/g, '').slice(0, 10)}`;
  const { error: pfErr } = await svc.from('portfolios').insert({
    user_id: userId,
    resume_id: resumeId,
    slug,
    theme: 'minimal',
    headline: '演示公开作品集',
    selected_project_ids: [projId],
  });
  if (pfErr && pfErr.code !== '23505') die(`portfolios: ${pfErr.message}`);

  console.log('\n── Demo seed OK ──');
  console.log('Login email:   ', DEMO_EMAIL);
  console.log('Login password:', DEMO_PASSWORD);
  if (loginUsernameSaved) console.log('Username login:', loginUsernameSaved);
  console.log('Public portfolio (if inserted):', `/p/${slug}`);
  console.log('Resume id:', resumeId);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
