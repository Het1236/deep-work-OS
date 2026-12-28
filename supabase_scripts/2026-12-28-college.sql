-- Semesters, attendance and college work. Adds two tables and two empty columns; no existing row changes.
begin;
create table public.college_terms (
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (length(btrim(name)) between 1 and 40),   -- matches class_schedule.term
  starts_on date not null,
  ends_on date not null check (ends_on > starts_on),
  counted_from date not null,                                         -- attendance is counted from here
  min_pct smallint check (min_pct between 1 and 100),
  updated_at timestamptz not null default now(),
  primary key (user_id, name)
);
create table public.class_attendance (
  user_id uuid not null references auth.users(id) on delete cascade,
  date date not null,
  course text not null,                                               -- course code, or the title without one
  start_time time not null,
  term text not null,
  status text not null check (status in ('present', 'absent', 'cancelled')),
  updated_at timestamptz not null default now(),
  primary key (user_id, date, course, start_time)
);
alter table public.college_terms enable row level security;
alter table public.class_attendance enable row level security;
revoke all on public.college_terms, public.class_attendance from anon, authenticated;
grant select, insert, update, delete on public.college_terms, public.class_attendance to authenticated;
create policy "own terms" on public.college_terms for all to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "own attendance" on public.class_attendance for all to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
grant all on public.college_terms, public.class_attendance to service_role;
alter table public.tasks
  add column college_kind text check (college_kind in ('exam', 'quiz', 'assignment', 'project')),
  add column course text;
commit;
