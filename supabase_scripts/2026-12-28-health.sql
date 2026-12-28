-- Sleep and heart readings from the phone. Applied 28 Dec 2026. Adds two tables; no existing row changes.
-- The owner can read and delete; only the server writes.
create table public.health_nights (
  user_id uuid not null references auth.users(id) on delete cascade,
  start_at timestamptz not null,
  end_at timestamptz not null check (end_at > start_at),
  stages jsonb not null default '[]',      -- [[seconds from start, seconds long, stage], ...]
  hr smallint[] not null default '{}',     -- average per minute from start, 0 where nothing was measured
  low_hr smallint, avg_hr smallint,
  spo2_avg numeric(4,1), spo2_min numeric(4,1),
  updated_at timestamptz not null default now(),
  primary key (user_id, start_at)
);
create table public.health_days (
  user_id uuid not null references auth.users(id) on delete cascade,
  date date not null,
  steps integer,
  hr smallint[] not null default '{}',     -- average per minute from local midnight
  load numeric(6,1), covered smallint not null default 0,
  updated_at timestamptz not null default now(),
  primary key (user_id, date)
);
alter table public.health_nights enable row level security;
alter table public.health_days enable row level security;
revoke all on public.health_nights, public.health_days from anon, authenticated;
grant select, delete on public.health_nights, public.health_days to authenticated;
create policy "own nights read" on public.health_nights for select to authenticated using ((select auth.uid()) = user_id);
create policy "own nights delete" on public.health_nights for delete to authenticated using ((select auth.uid()) = user_id);
create policy "own days read" on public.health_days for select to authenticated using ((select auth.uid()) = user_id);
create policy "own days delete" on public.health_days for delete to authenticated using ((select auth.uid()) = user_id);
grant all on public.health_nights, public.health_days to service_role;
