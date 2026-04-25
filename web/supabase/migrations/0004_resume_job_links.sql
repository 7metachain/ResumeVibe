-- Many-to-many: one resume can target multiple JDs; one JD can have multiple resumes (separate rows).
-- `resumes.job_id` remains the primary「生成时所针对」的 JD；本表记录额外投递/归类关联。

create table if not exists public.resume_job_links (
  id uuid primary key default uuid_generate_v4(),
  resume_id uuid not null references public.resumes (id) on delete cascade,
  job_id uuid not null references public.jobs (id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (resume_id, job_id)
);

create index if not exists resume_job_links_resume_idx on public.resume_job_links (resume_id);
create index if not exists resume_job_links_job_idx on public.resume_job_links (job_id);

alter table public.resume_job_links enable row level security;

drop policy if exists "resume_job_links_select" on public.resume_job_links;
drop policy if exists "resume_job_links_insert" on public.resume_job_links;
drop policy if exists "resume_job_links_delete" on public.resume_job_links;

create policy "resume_job_links_select" on public.resume_job_links
  for select using (
    exists (select 1 from public.resumes r where r.id = resume_job_links.resume_id and r.user_id = auth.uid())
  );

create policy "resume_job_links_insert" on public.resume_job_links
  for insert with check (
    exists (select 1 from public.resumes r where r.id = resume_job_links.resume_id and r.user_id = auth.uid())
  );

create policy "resume_job_links_delete" on public.resume_job_links
  for delete using (
    exists (select 1 from public.resumes r where r.id = resume_job_links.resume_id and r.user_id = auth.uid())
  );

grant select, insert, delete on table public.resume_job_links to authenticated;
grant all on table public.resume_job_links to service_role;

insert into public.resume_job_links (resume_id, job_id)
select r.id, r.job_id
from public.resumes r
where r.job_id is not null
on conflict (resume_id, job_id) do nothing;
