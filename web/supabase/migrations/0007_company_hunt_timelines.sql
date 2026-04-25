-- 按公司的求职时间线（投递后手动记录面试 / Offer / 反馈等），与 applications 看板互补。

create table if not exists public.company_hunt_timelines (
  id uuid primary key default uuid_generate_v4(),
  user_id uuid not null references auth.users on delete cascade,
  display_company text not null,
  company_key text not null,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, company_key)
);

create index if not exists company_hunt_timelines_user_idx on public.company_hunt_timelines (user_id);

create table if not exists public.company_hunt_events (
  id uuid primary key default uuid_generate_v4(),
  timeline_id uuid not null references public.company_hunt_timelines (id) on delete cascade,
  occurred_at timestamptz not null default now(),
  kind text not null
    check (kind in ('note', 'applied', 'screen', 'interview', 'offer', 'reject', 'other')),
  title text not null,
  body text,
  created_at timestamptz not null default now()
);

create index if not exists company_hunt_events_timeline_idx on public.company_hunt_events (timeline_id, occurred_at desc);

alter table public.company_hunt_timelines enable row level security;
alter table public.company_hunt_events enable row level security;

drop policy if exists "company_hunt_timelines_owner" on public.company_hunt_timelines;
create policy "company_hunt_timelines_owner" on public.company_hunt_timelines
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "company_hunt_events_owner" on public.company_hunt_events;
create policy "company_hunt_events_owner" on public.company_hunt_events
  for all using (
    exists (
      select 1 from public.company_hunt_timelines t
      where t.id = company_hunt_events.timeline_id and t.user_id = auth.uid()
    )
  )
  with check (
    exists (
      select 1 from public.company_hunt_timelines t
      where t.id = company_hunt_events.timeline_id and t.user_id = auth.uid()
    )
  );

grant select, insert, update, delete on table public.company_hunt_timelines to authenticated;
grant select, insert, update, delete on table public.company_hunt_events to authenticated;
grant all on table public.company_hunt_timelines to service_role;
grant all on table public.company_hunt_events to service_role;
