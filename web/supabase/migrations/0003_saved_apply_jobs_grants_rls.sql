-- 可选：与 0002 重复的安全补丁（已执行完整 0002 时可再跑一遍，无副作用）。
-- 若单独执行本文件且未执行过 0002，会报错提示先建表。

do $guard$
begin
  if to_regclass('public.saved_apply_jobs') is null then
    raise exception
      'public.saved_apply_jobs 不存在：请先在 Supabase SQL Editor 中完整执行 0002_saved_apply_jobs.sql（创建表与策略），再执行本文件；若已执行 0002，可忽略本文件。';
  end if;
end
$guard$;

grant select, insert, update, delete on table public.saved_apply_jobs to authenticated;
grant all on table public.saved_apply_jobs to service_role;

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
