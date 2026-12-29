-- Google Calendar as the source of the timetable. Run once.
begin;
create table public.calendar_links (
  user_id uuid primary key references auth.users(id) on delete cascade,
  -- Anyone with this address can read the calendar, so only the server may read it.
  url text not null,
  name text,
  synced_at timestamptz,
  tried_at timestamptz,
  problem text,
  created_at timestamptz not null default now()
);
alter table public.calendar_links enable row level security;
revoke all on public.calendar_links from anon, authenticated;
grant select (user_id, name, synced_at, problem) on public.calendar_links to authenticated;
grant all on public.calendar_links to service_role;
create policy "own calendar link" on public.calendar_links for select to authenticated using ((select auth.uid()) = user_id);

alter table public.class_schedule
  add column from_date date,
  add column until_date date,
  add column skip_dates date[],
  add column counts boolean not null default true,
  add column source text check (source in ('google'));
alter table public.day_overrides add column source text check (source in ('google'));
alter table public.tasks add column gcal_id text;
create unique index tasks_gcal_id on public.tasks (user_id, gcal_id) where gcal_id is not null;
-- Teaching hours are in the day, but nobody takes your attendance there.
update public.class_schedule set counts = false where title ilike 'TA:%';
commit;
