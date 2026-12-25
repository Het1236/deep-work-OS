-- Evening check-in and Strava health. Adds new columns only; no existing data changes.
begin;
alter table public.notification_settings
  add column if not exists evening_checkin boolean not null default true,
  add column if not exists last_evening_sent date;
alter table public.strava_accounts add column if not exists last_error text;
commit;
