-- JD 分组：同一公司多条待投 → 默认「一母多胎」；单条 →「独立全量」。
-- 用户后续可在产品内调整分组（迭代 UI）；此处提供表结构 + resumes 扩展字段。

create table if not exists public.resume_jd_groups (
  id uuid primary key default uuid_generate_v4(),
  user_id uuid not null references auth.users on delete cascade,
  display_company text not null,
  company_key text not null,
  strategy text not null default 'mother_cluster'
    check (strategy in ('mother_cluster', 'independent_each')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists resume_jd_groups_user_idx on public.resume_jd_groups (user_id);

create table if not exists public.resume_jd_group_jobs (
  group_id uuid not null references public.resume_jd_groups (id) on delete cascade,
  job_id uuid not null references public.jobs (id) on delete cascade,
  primary key (group_id, job_id)
);

create index if not exists resume_jd_group_jobs_job_idx on public.resume_jd_group_jobs (job_id);

alter table public.resume_jd_groups enable row level security;
alter table public.resume_jd_group_jobs enable row level security;

drop policy if exists "resume_jd_groups_owner" on public.resume_jd_groups;
create policy "resume_jd_groups_owner" on public.resume_jd_groups
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "resume_jd_group_jobs_owner" on public.resume_jd_group_jobs;
create policy "resume_jd_group_jobs_owner" on public.resume_jd_group_jobs
  for all using (
    exists (
      select 1 from public.resume_jd_groups g
      where g.id = resume_jd_group_jobs.group_id and g.user_id = auth.uid()
    )
  )
  with check (
    exists (
      select 1 from public.resume_jd_groups g
      where g.id = resume_jd_group_jobs.group_id and g.user_id = auth.uid()
    )
  );

grant select, insert, update, delete on table public.resume_jd_groups to authenticated;
grant select, insert, update, delete on table public.resume_jd_group_jobs to authenticated;
grant all on table public.resume_jd_groups to service_role;
grant all on table public.resume_jd_group_jobs to service_role;

alter table public.resumes
  add column if not exists jd_group_id uuid references public.resume_jd_groups (id) on delete set null;

alter table public.resumes
  add column if not exists generation_kind text not null default 'full'
    check (generation_kind in ('full', 'mother', 'derived'));

alter table public.resumes
  add column if not exists parent_resume_id uuid references public.resumes (id) on delete set null;

create index if not exists resumes_jd_group_id_idx on public.resumes (jd_group_id);
