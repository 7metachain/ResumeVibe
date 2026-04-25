-- 首页日历：待办 / 与公司相关的求职备忘（按自然日）

create table if not exists public.home_planner_entries (
  id uuid primary key default uuid_generate_v4(),
  user_id uuid not null references auth.users on delete cascade,
  entry_date date not null,
  kind text not null
    check (kind in ('todo', 'company_status')),
  title text not null,
  body text,
  display_company text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists home_planner_entries_user_date_idx
  on public.home_planner_entries (user_id, entry_date desc);

drop trigger if exists home_planner_entries_updated_at on public.home_planner_entries;
create trigger home_planner_entries_updated_at
  before update on public.home_planner_entries
  for each row execute function set_updated_at();

alter table public.home_planner_entries enable row level security;

drop policy if exists "home_planner_entries_owner" on public.home_planner_entries;
create policy "home_planner_entries_owner" on public.home_planner_entries
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

grant select, insert, update, delete on table public.home_planner_entries to authenticated;
grant all on table public.home_planner_entries to service_role;
