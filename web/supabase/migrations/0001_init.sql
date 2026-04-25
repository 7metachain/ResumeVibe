-- ============================================================
-- 0001_init.sql — Initial schema (idempotent)
-- ============================================================
-- Source of truth: docs/data-model.md
-- This file is safe to re-run; every statement is guarded.
-- All future changes go in 0002_*.sql, 0003_*.sql, etc.
-- ============================================================

-- ─── Extensions ──────────────────────────────────────────────
create extension if not exists "uuid-ossp";
create extension if not exists "pgcrypto";

-- ─── Enums (idempotent) ──────────────────────────────────────
do $$ begin
  create type atom_dimension as enum (
    'business', 'goal', 'data_tool', 'method', 'collab', 'outcome', 'reflection'
  );
exception when duplicate_object then null; end $$;

do $$ begin
  create type job_source as enum ('boss', 'manual');
exception when duplicate_object then null; end $$;

do $$ begin
  create type job_status as enum ('active', 'expired', 'removed');
exception when duplicate_object then null; end $$;

do $$ begin
  create type application_status as enum (
    'draft', 'applied', 'viewed', 'chatting',
    'interview_1', 'interview_2', 'interview_final',
    'offer', 'rejected', 'ghosted'
  );
exception when duplicate_object then null; end $$;

do $$ begin
  create type scraper_account_status as enum ('active', 'cooldown', 'banned');
exception when duplicate_object then null; end $$;

-- ─── Helper: updated_at trigger ─────────────────────────────
create or replace function set_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ============================================================
-- USER PRIVATE TABLES
-- ============================================================

-- ─── profiles ────────────────────────────────────────────────
create table if not exists profiles (
  user_id uuid primary key references auth.users on delete cascade,
  email text not null,
  name text,
  headline text,
  phone text,
  links jsonb default '[]'::jsonb,
  basics_jsonb jsonb default '{}'::jsonb,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

drop trigger if exists profiles_updated_at on profiles;
create trigger profiles_updated_at before update on profiles
  for each row execute function set_updated_at();

alter table profiles enable row level security;

drop policy if exists "owner_select" on profiles;
drop policy if exists "owner_insert" on profiles;
drop policy if exists "owner_update" on profiles;
drop policy if exists "owner_delete" on profiles;
create policy "owner_select" on profiles for select using (user_id = auth.uid());
create policy "owner_insert" on profiles for insert with check (user_id = auth.uid());
create policy "owner_update" on profiles for update using (user_id = auth.uid());
create policy "owner_delete" on profiles for delete using (user_id = auth.uid());

-- ─── experiences ─────────────────────────────────────────────
create table if not exists experiences (
  id uuid primary key default uuid_generate_v4(),
  user_id uuid not null references auth.users on delete cascade,
  title text not null,
  company text not null,
  start_date date,
  end_date date,
  bullets jsonb default '[]'::jsonb,
  tags text[] default '{}',
  display_order int default 0
);

create index if not exists experiences_user_id_idx on experiences(user_id);

alter table experiences enable row level security;
drop policy if exists "owner_all" on experiences;
create policy "owner_all" on experiences using (user_id = auth.uid()) with check (user_id = auth.uid());

-- ─── projects ───────────────────────────────────────────────
create table if not exists projects (
  id uuid primary key default uuid_generate_v4(),
  user_id uuid not null references auth.users on delete cascade,
  title text not null,
  summary text,
  role text,
  tech text[] default '{}',
  links jsonb default '[]'::jsonb,
  media jsonb default '[]'::jsonb,
  tags text[] default '{}',
  display_order int default 0
);

create index if not exists projects_user_id_idx on projects(user_id);

alter table projects enable row level security;
drop policy if exists "owner_all" on projects;
create policy "owner_all" on projects using (user_id = auth.uid()) with check (user_id = auth.uid());

-- ─── project_atoms ──────────────────────────────────────────
create table if not exists project_atoms (
  id uuid primary key default uuid_generate_v4(),
  project_id uuid not null references projects on delete cascade,
  dimension atom_dimension not null,
  raw_text text not null,
  metric jsonb,
  source_confidence numeric(3,2) default 1.00,
  created_at timestamptz default now()
);

create index if not exists project_atoms_project_id_idx on project_atoms(project_id);

alter table project_atoms enable row level security;
drop policy if exists "owner_via_project" on project_atoms;
create policy "owner_via_project" on project_atoms
  using (exists (select 1 from projects p where p.id = project_atoms.project_id and p.user_id = auth.uid()))
  with check (exists (select 1 from projects p where p.id = project_atoms.project_id and p.user_id = auth.uid()));

-- ─── intents ────────────────────────────────────────────────
create table if not exists intents (
  user_id uuid primary key references auth.users on delete cascade,
  target_roles text[] default '{}',
  target_cities text[] default '{}',
  salary_min int,
  salary_max int,
  cross_tolerance text default 'medium' check (cross_tolerance in ('low','medium','high')),
  exclude_companies text[] default '{}',
  notes text,
  updated_at timestamptz default now()
);

drop trigger if exists intents_updated_at on intents;
create trigger intents_updated_at before update on intents
  for each row execute function set_updated_at();

alter table intents enable row level security;
drop policy if exists "owner_all" on intents;
create policy "owner_all" on intents using (user_id = auth.uid()) with check (user_id = auth.uid());

-- ============================================================
-- PUBLIC POOL: jobs
-- ============================================================

create table if not exists jobs (
  id uuid primary key default uuid_generate_v4(),
  source job_source not null,
  source_id text not null,
  source_url text not null,
  title text not null,
  company text not null,
  city text,
  district text,
  salary_text text,
  salary_min int,
  salary_max int,
  exp_text text,
  degree_text text,
  tags text[] default '{}',
  jd_text text,
  jd_parsed_jsonb jsonb,
  boss_jsonb jsonb,
  scraped_at timestamptz default now(),
  last_seen_at timestamptz default now(),
  status job_status default 'active',
  unique (source, source_id)
);

create index if not exists jobs_city_status_idx on jobs(city, status);
create index if not exists jobs_tags_gin on jobs using gin(tags);
create index if not exists jobs_search_gin on jobs using gin(to_tsvector('simple', title || ' ' || coalesce(jd_text, '')));
create index if not exists jobs_last_seen_idx on jobs(last_seen_at desc);

alter table jobs enable row level security;
drop policy if exists "authenticated_read_active" on jobs;
create policy "authenticated_read_active" on jobs for select
  using (auth.role() = 'authenticated' and status != 'removed');
-- Writes go through service_role (bypasses RLS); no insert/update/delete policies needed.

-- ============================================================
-- USER PRIVATE: resumes / portfolios / applications
-- ============================================================

-- ─── resumes ────────────────────────────────────────────────
create table if not exists resumes (
  id uuid primary key default uuid_generate_v4(),
  user_id uuid not null references auth.users on delete cascade,
  job_id uuid references jobs,
  jd_snapshot_jsonb jsonb,
  content_jsonb jsonb not null,
  evidence_map jsonb default '{}'::jsonb,
  user_overrides jsonb default '{}'::jsonb,
  version int default 1,
  prompt_version text,
  created_at timestamptz default now()
);

create index if not exists resumes_user_id_idx on resumes(user_id);
create index if not exists resumes_job_id_idx on resumes(job_id);

alter table resumes enable row level security;
drop policy if exists "owner_all" on resumes;
create policy "owner_all" on resumes using (user_id = auth.uid()) with check (user_id = auth.uid());

-- ─── portfolios ─────────────────────────────────────────────
create table if not exists portfolios (
  id uuid primary key default uuid_generate_v4(),
  user_id uuid not null references auth.users on delete cascade,
  resume_id uuid references resumes on delete set null,
  slug text not null unique,
  theme text default 'minimal',
  headline text,
  selected_project_ids uuid[] default '{}',
  view_count int default 0,
  password_hash text,
  expires_at timestamptz,
  published_at timestamptz default now()
);

create index if not exists portfolios_user_id_idx on portfolios(user_id);

alter table portfolios enable row level security;
drop policy if exists "public_read" on portfolios;
drop policy if exists "owner_insert" on portfolios;
drop policy if exists "owner_update" on portfolios;
drop policy if exists "owner_delete" on portfolios;
create policy "public_read" on portfolios for select using (true);
create policy "owner_insert" on portfolios for insert with check (user_id = auth.uid());
create policy "owner_update" on portfolios for update using (user_id = auth.uid());
create policy "owner_delete" on portfolios for delete using (user_id = auth.uid());

-- Atomic increment for view_count (used by service role; users cannot bump arbitrarily)
create or replace function increment_portfolio_view(p_slug text)
returns void language plpgsql security definer as $$
begin
  update portfolios set view_count = view_count + 1 where slug = p_slug;
end;
$$;

-- ─── applications ───────────────────────────────────────────
create table if not exists applications (
  id uuid primary key default uuid_generate_v4(),
  user_id uuid not null references auth.users on delete cascade,
  resume_id uuid references resumes on delete set null,
  job_id uuid references jobs,
  status application_status default 'draft',
  applied_at timestamptz,
  status_history jsonb default '[]'::jsonb,
  notes text,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

create index if not exists applications_user_id_idx on applications(user_id);
create index if not exists applications_status_idx on applications(user_id, status);

drop trigger if exists applications_updated_at on applications;
create trigger applications_updated_at before update on applications
  for each row execute function set_updated_at();

alter table applications enable row level security;
drop policy if exists "owner_all" on applications;
create policy "owner_all" on applications using (user_id = auth.uid()) with check (user_id = auth.uid());

-- ============================================================
-- SCRAPER PRIVATE (service-role only, no policies)
-- ============================================================

create table if not exists scraper_accounts (
  id uuid primary key default uuid_generate_v4(),
  label text not null unique,
  cookie_jsonb jsonb not null,
  last_used_at timestamptz,
  cookie_refreshed_at timestamptz default now(),
  status scraper_account_status default 'active',
  daily_quota int default 200,
  used_today int default 0,
  notes text
);

alter table scraper_accounts enable row level security;
-- No policies → only service_role can access

create table if not exists scraper_jobs (
  id uuid primary key default uuid_generate_v4(),
  keyword text not null,
  city text not null,
  last_run_at timestamptz,
  next_run_at timestamptz default now(),
  total_scraped int default 0,
  enabled boolean default true,
  unique (keyword, city)
);

alter table scraper_jobs enable row level security;
-- No policies → only service_role can access

-- ============================================================
-- AUTOMATION
-- ============================================================

-- Auto-create profile on user signup.
-- Wrapped in a BEGIN/EXCEPTION block so that a profile-insert failure NEVER
-- blocks Supabase Auth from creating the user (which would surface as
-- "Database error saving new user" on the login page).
create or replace function handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  begin
    insert into profiles (user_id, email, name)
    values (
      new.id,
      new.email,
      coalesce(new.raw_user_meta_data->>'name', split_part(new.email, '@', 1))
    )
    on conflict (user_id) do nothing;
  exception when others then
    raise warning 'handle_new_user failed for %: %', new.id, sqlerrm;
  end;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function handle_new_user();

-- Reset scraper daily counters at midnight (call from external cron or scraper service)
create or replace function reset_scraper_daily_counters()
returns void language plpgsql security definer as $$
begin
  update scraper_accounts set used_today = 0;
end;
$$;
