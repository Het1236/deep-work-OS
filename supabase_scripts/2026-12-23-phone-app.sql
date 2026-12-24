-- Life OS phone app. Applied 24 Dec 2026. Adds new things only; no existing row changes.
begin;

-- Phones that may send bank messages. The browser can look; only the server writes.
create table public.capture_devices (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null default 'Phone',
  token_hash text unique,                 -- sha256 of the phone's own token
  pair_code_hash text unique,             -- one-time, cleared on use
  pair_expires_at timestamptz,
  last_seen_at timestamptz not null default now(),
  last_sms_at timestamptz,
  sms_permission boolean not null default true,
  app_version text,
  alerted_at timestamptz,
  revoked_at timestamptz,
  created_at timestamptz not null default now()
);
create index capture_devices_user_idx on public.capture_devices (user_id);
alter table public.capture_devices enable row level security;
revoke all on public.capture_devices from anon, authenticated;
-- The two hashes are never readable from a browser.
grant select (id, user_id, name, last_seen_at, last_sms_at, sms_permission, app_version, alerted_at, revoked_at, created_at, pair_expires_at)
  on public.capture_devices to authenticated;
create policy "own phones" on public.capture_devices for select to authenticated using ((select auth.uid()) = user_id);

-- When the Gmail script last called, so its silence can be reported too.
create table public.capture_health (
  user_id uuid primary key references auth.users(id) on delete cascade,
  email_seen_at timestamptz not null default now(),
  email_alerted_at timestamptz
);
alter table public.capture_health enable row level security;
revoke all on public.capture_health from anon, authenticated;

-- One row per catch-up, with everything needed to undo it.
create table public.backfill_imports (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  tx_ids uuid[] not null,
  signal_ids uuid[] not null,
  adjustments jsonb not null,             -- [{row: <original transaction>, to: {type, amount} | null}]
  created_at timestamptz not null default now(),
  undone_at timestamptz
);
create index backfill_imports_user_idx on public.backfill_imports (user_id, created_at desc);
alter table public.backfill_imports enable row level security;
revoke all on public.backfill_imports from anon, authenticated;
grant select on public.backfill_imports to authenticated;
create policy "own imports" on public.backfill_imports for select to authenticated using ((select auth.uid()) = user_id);

alter table public.inbound_signals drop constraint inbound_signals_status_check;
alter table public.inbound_signals add constraint inbound_signals_status_check
  check (status in ('logged','enriched','pending_match','needs_review','ignored','duplicate','backfill'));
alter table public.merchant_rules add column label text;

-- Adds a reviewed catch-up. Everything saves, or nothing does.
create function public.apply_sms_backfill(p_user uuid, p_plan jsonb) returns uuid
language plpgsql set search_path = '' as $$
declare
  v_import uuid;
  a jsonb;
  v_row public.transactions%rowtype;
  v_saved jsonb := '[]'::jsonb;
  v_signals uuid[];
begin
  -- Two taps on "Add" cannot run together.
  perform pg_advisory_xact_lock(hashtextextended(p_user::text, 0));

  select coalesce(array_agg(s::uuid), '{}') into v_signals
    from jsonb_array_elements(p_plan->'inserts') i, jsonb_array_elements_text(i->'signal_ids') s;
  if exists (select 1 from unnest(v_signals) x
             where not exists (select 1 from public.inbound_signals g where g.id = x and g.user_id = p_user and g.status = 'backfill')) then
    raise exception 'catch-up list is out of date';
  end if;

  for a in select * from jsonb_array_elements(p_plan->'adjustments') loop
    select * into v_row from public.transactions where id = (a->>'id')::uuid and user_id = p_user for update;
    if not found or v_row.type <> a->'from'->>'type' or v_row.amount <> (a->'from'->>'amount')::numeric then
      raise exception 'a balance correction changed since the list was made';
    end if;
    v_saved := v_saved || jsonb_build_array(jsonb_build_object('row', to_jsonb(v_row), 'to', a->'to'));
    if jsonb_typeof(a->'to') = 'object' then
      update public.transactions set type = a->'to'->>'type', amount = (a->'to'->>'amount')::numeric where id = v_row.id;
    else
      delete from public.transactions where id = v_row.id;
    end if;
  end loop;

  insert into public.transactions (id, user_id, type, amount, category_id, account_id, to_account_id, scope, txn_date, note, source, merchant, bank_ref, created_at)
  select x.id, p_user, x.type, x.amount, x.category_id, x.account_id, x.to_account_id, 'self', x.txn_date, x.note, 'sms', x.merchant, x.bank_ref, x.created_at
    from jsonb_to_recordset(p_plan->'inserts') as x(id uuid, type text, amount numeric, category_id uuid, account_id uuid, to_account_id uuid, txn_date date, note text, merchant text, bank_ref text, created_at timestamptz);

  update public.inbound_signals g set status = 'logged', transaction_id = (i->>'id')::uuid
    from jsonb_array_elements(p_plan->'inserts') i
   where g.user_id = p_user and i->'signal_ids' ? g.id::text;

  insert into public.backfill_imports (user_id, tx_ids, signal_ids, adjustments)
  values (p_user, (select coalesce(array_agg((i->>'id')::uuid), '{}') from jsonb_array_elements(p_plan->'inserts') i), v_signals, v_saved)
  returning id into v_import;
  return v_import;
end $$;

-- Puts everything back as it was before that catch-up.
create function public.undo_sms_backfill(p_user uuid, p_import uuid) returns void
language plpgsql set search_path = '' as $$
declare
  v_imp public.backfill_imports%rowtype;
  a jsonb;
  v_old public.transactions%rowtype;
  v_now public.transactions%rowtype;
begin
  perform pg_advisory_xact_lock(hashtextextended(p_user::text, 0));
  select * into v_imp from public.backfill_imports where id = p_import and user_id = p_user and undone_at is null for update;
  if not found then raise exception 'nothing to undo'; end if;
  if exists (select 1 from public.backfill_imports where user_id = p_user and undone_at is null and created_at > v_imp.created_at) then
    raise exception 'undo the newer catch-up first';
  end if;

  update public.inbound_signals set status = 'backfill', transaction_id = null where user_id = p_user and id = any(v_imp.signal_ids);
  delete from public.transactions where user_id = p_user and id = any(v_imp.tx_ids);

  for a in select * from jsonb_array_elements(v_imp.adjustments) loop
    v_old := jsonb_populate_record(null::public.transactions, a->'row');
    if jsonb_typeof(a->'to') = 'object' then
      select * into v_now from public.transactions where id = v_old.id and user_id = p_user for update;
      if not found or v_now.type <> a->'to'->>'type' or v_now.amount <> (a->'to'->>'amount')::numeric then
        raise exception 'a balance correction was edited after the catch-up';
      end if;
      update public.transactions set type = v_old.type, amount = v_old.amount where id = v_old.id;
    else
      insert into public.transactions select v_old.*;
    end if;
  end loop;
  update public.backfill_imports set undone_at = now() where id = p_import;
end $$;

revoke all on function public.apply_sms_backfill(uuid, jsonb) from public, anon, authenticated;
revoke all on function public.undo_sms_backfill(uuid, uuid) from public, anon, authenticated;
grant execute on function public.apply_sms_backfill(uuid, jsonb) to service_role;
grant execute on function public.undo_sms_backfill(uuid, uuid) to service_role;

commit;
