-- User-curated list of jobs they intend to apply to（岗位市场「待投岗位」）。
-- 本文件自包含：建表 + 索引 + RLS + GRANT。只需执行这一份即可。

create table if not exists public.saved_apply_jobs (
  id uuid primary key default uuid_generate_v4(),
  user_id uuid not null references auth.users on delete cascade,
  job_id uuid not null references public.jobs (id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (user_id, job_id)
);

create index if not exists saved_apply_jobs_user_created_idx
  on public.saved_apply_jobs (user_id, created_at desc);

alter table public.saved_apply_jobs enable row level security;

-- 清理旧版 FOR ALL 或拆分策略，便于重复执行
drop policy if exists "saved_apply_jobs_owner_all" on public.saved_apply_jobs;
drop policy if exists "saved_apply_jobs_select_own" on public.saved_apply_jobs;
drop policy if exists "saved_apply_jobs_insert_own" on public.saved_apply_jobs;
drop policy if exists "saved_apply_jobs_delete_own" on public.saved_apply_jobs;
drop policy if exists "saved_apply_jobs_update_own" on public.saved_apply_jobs;

create policy "saved_apply_jobs_select_own" on public.saved_apply_jobs
  for select using (auth.uid() = user_id);

create policy "saved_apply_jobs_insert_own" on public.saved_apply_jobs
  for insert with check (auth.uid() = user_id);

create policy "saved_apply_jobs_delete_own" on public.saved_apply_jobs
  for delete using (auth.uid() = user_id);

create policy "saved_apply_jobs_update_own" on public.saved_apply_jobs
  for update using (auth.uid() = user_id) with check (auth.uid() = user_id);

grant select, insert, update, delete on table public.saved_apply_jobs to authenticated;
grant all on table public.saved_apply_jobs to service_role;
