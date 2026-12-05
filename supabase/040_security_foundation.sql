-- ============================================================================
-- Update 037, database part (file 040): the security foundation.
-- Run once in the Supabase SQL Editor, after 039. Safe to run again.
--
-- What this adds:
--  * A security log (flags, lifts, reversals, manual point changes, setting changes). Nothing in it is ever edited by the app.
--  * Per-network (IP) limits that FLAG and SLOW, never ban: when one network does far more point-related actions than any
--    real group would, it is flagged for a few days and allowed one action every few seconds. The owner can lift it with a
--    button, and can list trusted networks (such as the campus Wi-Fi) that are never slowed.
--  * Reversals: the owner can undo a cheating transaction. The original stays, a new "reversal" record is added with the reason
--    and the owner's name. A balance may go below zero (it then blocks spending until it is back above zero).
--  * The points history can no longer be edited, only added to.
--  * FIX: several students gifting the same person at the same moment could pass her daily receiving limit together. The
--    receiver is now locked first. The same lock now protects the daily and lifetime invite caps.
--  * Manual point changes now need a short reason and are logged with the owner's identity.
--  * Screenshots sent with a bug report must now have the exact file name the app creates.
-- ============================================================================

-- ---------------------------------------------------------------------------
-- Settings the owner can change (one row)
-- ---------------------------------------------------------------------------
create table if not exists public.security_settings (
  id boolean primary key default true check (id),
  ip_limits_enabled boolean not null default true,
  ip_window_minutes integer not null default 10 check (ip_window_minutes between 1 and 1440),
  ip_flag_threshold integer not null default 300 check (ip_flag_threshold between 10 and 100000),
  ip_restriction_days integer not null default 2 check (ip_restriction_days between 1 and 14),
  ip_slow_gap_seconds integer not null default 20 check (ip_slow_gap_seconds between 1 and 3600)
);
insert into public.security_settings (id) values (true) on conflict (id) do nothing;
alter table public.security_settings enable row level security;   -- no policies: read and written only by the owner functions below

create table if not exists public.trusted_ips (
  ip text primary key,
  note text not null default '' check (length(note) <= 100),
  created_at timestamptz not null default now()
);
alter table public.trusted_ips enable row level security;

create table if not exists public.ip_hits (
  ip text not null,
  minute timestamptz not null,
  hits integer not null default 0,
  primary key (ip, minute)
);
alter table public.ip_hits enable row level security;

create table if not exists public.ip_restrictions (
  id uuid primary key default gen_random_uuid(),
  ip text not null,
  reason text not null default '',
  hits_when_flagged integer not null default 0,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  last_action_at timestamptz,
  lifted_at timestamptz,
  lifted_by uuid references public.profiles (id) on delete set null
);
create unique index if not exists ip_restrictions_one_open on public.ip_restrictions (ip) where lifted_at is null;
create index if not exists ip_restrictions_created_idx on public.ip_restrictions (created_at desc);
alter table public.ip_restrictions enable row level security;

create table if not exists public.security_events (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  kind text not null,
  severity text not null default 'info' check (severity in ('info', 'warning', 'alert')),
  user_id uuid references public.profiles (id) on delete set null,
  ip text,
  detail jsonb not null default '{}'::jsonb
);
create index if not exists security_events_created_idx on public.security_events (created_at desc);
create index if not exists security_events_kind_idx on public.security_events (kind, created_at desc);
alter table public.security_events enable row level security;

revoke all on table public.security_settings, public.trusted_ips, public.ip_hits, public.ip_restrictions, public.security_events from anon, authenticated;

-- ---------------------------------------------------------------------------
-- Which network is this request from? Cloudflare's own header first (it cannot be faked by the visitor), then the usual
-- proxy headers. Phones on mobile data and many students on one Wi-Fi can share an address, so an address is only a hint.
-- IPv6 addresses are grouped by their first 64 bits (one home or phone), because one person can use many of them.
-- ---------------------------------------------------------------------------
create or replace function public.request_ip()
returns text
language plpgsql stable set search_path = public
as $$
declare
  h jsonb;
  v text;
  i inet;
begin
  begin
    h := nullif(current_setting('request.headers', true), '')::jsonb;
  exception when others then
    h := null;
  end;
  if h is null then return null; end if;
  v := coalesce(nullif(trim(h ->> 'cf-connecting-ip'), ''), nullif(trim(h ->> 'x-real-ip'), ''), nullif(trim(split_part(coalesce(h ->> 'x-forwarded-for', ''), ',', 1)), ''));
  if v is null then return null; end if;
  begin
    i := v::inet;
  exception when others then
    return null;
  end;
  if family(i) = 6 then return host(network(set_masklen(i, 64))); end if;
  return host(i);
end;
$$;
revoke all on function public.request_ip() from public, anon, authenticated;

-- Writes one line in the security log. Used by the functions in this file and by other database functions only.
create or replace function public.log_security_event(p_kind text, p_severity text, p_user uuid, p_detail jsonb)
returns void
language plpgsql security definer set search_path = public
as $$
begin
  insert into public.security_events (kind, severity, user_id, ip, detail)
    values (left(p_kind, 60), case when p_severity in ('info', 'warning', 'alert') then p_severity else 'info' end, p_user, public.request_ip(), coalesce(p_detail, '{}'::jsonb));
end;
$$;
revoke all on function public.log_security_event(text, text, uuid, jsonb) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- The slow-down. Called at the start of actions that earn or move points. Returns true when the action may go ahead.
--  * A trusted network is never limited.
--  * Otherwise every call is counted for the network. If a network does more than the owner's threshold inside the window, it
--    is FLAGGED for a few days (written to the security log) and from then on may do one action every few seconds.
--  * The current action is never refused at the moment of flagging. A flag never bans anyone, and the owner can lift it.
-- ---------------------------------------------------------------------------
create or replace function public.guard_sensitive_action(p_kind text)
returns boolean
language plpgsql security definer set search_path = public
as $$
declare
  v_ip text := public.request_ip();
  s public.security_settings%rowtype;
  v_r public.ip_restrictions%rowtype;
  v_total integer;
begin
  if v_ip is null then return true; end if;
  select * into s from public.security_settings where id;
  if not found or not s.ip_limits_enabled then return true; end if;
  if exists (select 1 from public.trusted_ips where ip = v_ip) then return true; end if;

  insert into public.ip_hits (ip, minute, hits) values (v_ip, date_trunc('minute', now()), 1)
    on conflict (ip, minute) do update set hits = public.ip_hits.hits + 1;

  select * into v_r from public.ip_restrictions where ip = v_ip and lifted_at is null and expires_at > now() for update;
  if found then
    if v_r.last_action_at is not null and v_r.last_action_at > now() - make_interval(secs => s.ip_slow_gap_seconds) then
      return false;
    end if;
    update public.ip_restrictions set last_action_at = now() where id = v_r.id;
    return true;
  end if;

  select coalesce(sum(hits), 0) into v_total from public.ip_hits where ip = v_ip and minute > now() - make_interval(mins => s.ip_window_minutes);
  if v_total > s.ip_flag_threshold then
    update public.ip_restrictions set lifted_at = now() where ip = v_ip and lifted_at is null;   -- an old flag that ran out
    begin
      insert into public.ip_restrictions (ip, reason, hits_when_flagged, expires_at, last_action_at)
        values (v_ip, left('Too many actions (' || coalesce(p_kind, '') || ')', 120), v_total, now() + make_interval(days => s.ip_restriction_days), now());
      perform public.log_security_event('ip_flagged', 'warning', auth.uid(), jsonb_build_object('hits', v_total, 'window_minutes', s.ip_window_minutes, 'last_action', p_kind));
    exception when unique_violation then
      null;   -- another request flagged it at the same moment
    end;
  end if;
  return true;
end;
$$;
revoke all on function public.guard_sensitive_action(text) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Reversals
-- ---------------------------------------------------------------------------
alter table public.points_transactions drop constraint if exists points_transactions_kind_check;
alter table public.points_transactions add constraint points_transactions_kind_check check (kind in
  ('game_award', 'campaign_award', 'gift_sent', 'gift_received', 'redemption', 'admin_adjustment', 'ad_view', 'game_retry', 'game_purchase',
   'game_speed', 'treasure', 'signup_bonus', 'daily_login', 'event_view', 'tour', 'reversal'));

create table if not exists public.points_reversals (
  tx_id uuid primary key references public.points_transactions (id) on delete cascade,   -- a transaction can be reversed only once
  reversal_tx_id uuid not null references public.points_transactions (id) on delete cascade,
  reversed_by uuid references public.profiles (id) on delete set null,
  reason text not null check (length(reason) between 3 and 200),
  created_at timestamptz not null default now()
);
alter table public.points_reversals enable row level security;
revoke all on table public.points_reversals from anon, authenticated;

-- The points history can only be added to. (Deleting an account still removes its history, through the account itself.)
create or replace function public.points_ledger_guard()
returns trigger
language plpgsql set search_path = public
as $$
begin
  raise exception 'Points history cannot be changed';
end;
$$;
drop trigger if exists points_ledger_no_update on public.points_transactions;
create trigger points_ledger_no_update before update on public.points_transactions for each row execute function public.points_ledger_guard();

-- Owner only: undo one transaction. The original stays; a new "reversal" record takes the same points back (or gives them back),
-- with the reason and the owner's name in the log. The balance is allowed to go below zero.
create or replace function public.owner_reverse_transaction(p_tx uuid, p_reason text)
returns uuid
language plpgsql security definer set search_path = public
as $$
declare
  v_tx public.points_transactions%rowtype;
  v_reason text := left(trim(coalesce(p_reason, '')), 200);
  v_new uuid;
begin
  if not public.is_owner() then raise exception 'Owner only'; end if;
  if length(v_reason) < 3 then raise exception 'Add a short reason for this reversal'; end if;
  select * into v_tx from public.points_transactions where id = p_tx for update;
  if not found then raise exception 'Transaction not found'; end if;
  if v_tx.kind = 'reversal' then raise exception 'A reversal cannot be reversed'; end if;
  if v_tx.kind = 'redemption' then raise exception 'Cancel the order instead of reversing a purchase'; end if;
  if exists (select 1 from public.points_reversals where tx_id = p_tx) then raise exception 'That transaction was already reversed'; end if;

  insert into public.points_transactions (user_id, amount, kind, note)
    values (v_tx.user_id, -v_tx.amount, 'reversal', left('Reversal: ' || v_reason, 200))
    returning id into v_new;
  insert into public.points_reversals (tx_id, reversal_tx_id, reversed_by, reason) values (p_tx, v_new, auth.uid(), v_reason);
  perform public.log_security_event('reversal', 'alert', v_tx.user_id,
    jsonb_build_object('transaction', p_tx, 'reversal', v_new, 'amount', -v_tx.amount, 'original_kind', v_tx.kind, 'reason', v_reason, 'by', auth.uid()));
  insert into public.notifications (user_id, title, body, link)
    values (v_tx.user_id, 'Points changed on your account', 'The Snacktic team corrected your points. Please read the Fair play notice.', '/fair-play');
  return v_new;
end;
$$;
revoke all on function public.owner_reverse_transaction(uuid, text) from public, anon;
grant execute on function public.owner_reverse_transaction(uuid, text) to authenticated;

-- Owner only: one student's recent transactions, so a bad one can be found and reversed.
create or replace function public.owner_find_transactions(p_username text, p_limit integer default 40)
returns table (id uuid, created_at timestamptz, kind text, amount integer, note text, reversed boolean, username text)
language plpgsql security definer set search_path = public
as $$
begin
  if not public.is_owner() then raise exception 'Owner only'; end if;
  return query
    select t.id, t.created_at, t.kind, t.amount, t.note, exists (select 1 from public.points_reversals r where r.tx_id = t.id), p.username::text
    from public.points_transactions t join public.profiles p on p.id = t.user_id
    where lower(p.username) = lower(trim(coalesce(p_username, '')))
    order by t.created_at desc
    limit greatest(least(coalesce(p_limit, 40), 200), 1);
end;
$$;
revoke all on function public.owner_find_transactions(text, integer) from public, anon;
grant execute on function public.owner_find_transactions(text, integer) to authenticated;

-- ---------------------------------------------------------------------------
-- Owner tools for the Security page
-- ---------------------------------------------------------------------------
create or replace function public.owner_get_security_settings()
returns table (ip_limits_enabled boolean, ip_window_minutes integer, ip_flag_threshold integer, ip_restriction_days integer, ip_slow_gap_seconds integer)
language plpgsql security definer set search_path = public
as $$
begin
  if not public.is_owner() then raise exception 'Owner only'; end if;
  return query select s.ip_limits_enabled, s.ip_window_minutes, s.ip_flag_threshold, s.ip_restriction_days, s.ip_slow_gap_seconds from public.security_settings s where s.id;
end;
$$;
revoke all on function public.owner_get_security_settings() from public, anon;
grant execute on function public.owner_get_security_settings() to authenticated;

create or replace function public.owner_set_security_settings(p_enabled boolean, p_window integer, p_threshold integer, p_days integer, p_gap integer)
returns void
language plpgsql security definer set search_path = public
as $$
declare
  v_old public.security_settings%rowtype;
begin
  if not public.is_owner() then raise exception 'Owner only'; end if;
  if p_window is null or p_window < 1 or p_window > 1440 then raise exception 'The time window must be 1 to 1440 minutes'; end if;
  if p_threshold is null or p_threshold < 10 or p_threshold > 100000 then raise exception 'The action limit must be 10 to 100000'; end if;
  if p_days is null or p_days < 1 or p_days > 14 then raise exception 'The slow-down must last 1 to 14 days'; end if;
  if p_gap is null or p_gap < 1 or p_gap > 3600 then raise exception 'The wait between actions must be 1 to 3600 seconds'; end if;
  select * into v_old from public.security_settings where id;
  update public.security_settings set ip_limits_enabled = coalesce(p_enabled, true), ip_window_minutes = p_window, ip_flag_threshold = p_threshold,
    ip_restriction_days = p_days, ip_slow_gap_seconds = p_gap where id;
  perform public.log_security_event('settings_changed', 'info', auth.uid(),
    jsonb_build_object('before', to_jsonb(v_old) - 'id', 'after', jsonb_build_object('ip_limits_enabled', coalesce(p_enabled, true), 'ip_window_minutes', p_window, 'ip_flag_threshold', p_threshold, 'ip_restriction_days', p_days, 'ip_slow_gap_seconds', p_gap)));
end;
$$;
revoke all on function public.owner_set_security_settings(boolean, integer, integer, integer, integer) from public, anon;
grant execute on function public.owner_set_security_settings(boolean, integer, integer, integer, integer) to authenticated;

create or replace function public.owner_list_ip_restrictions()
returns table (id uuid, ip text, reason text, hits_when_flagged integer, created_at timestamptz, expires_at timestamptz, lifted_at timestamptz, lifted_by_name text, active boolean)
language plpgsql security definer set search_path = public
as $$
begin
  if not public.is_owner() then raise exception 'Owner only'; end if;
  return query
    select r.id, r.ip, r.reason, r.hits_when_flagged, r.created_at, r.expires_at, r.lifted_at, p.username::text, (r.lifted_at is null and r.expires_at > now())
    from public.ip_restrictions r left join public.profiles p on p.id = r.lifted_by
    order by r.created_at desc limit 100;
end;
$$;
revoke all on function public.owner_list_ip_restrictions() from public, anon;
grant execute on function public.owner_list_ip_restrictions() to authenticated;

create or replace function public.owner_lift_ip_restriction(p_id uuid)
returns void
language plpgsql security definer set search_path = public
as $$
declare
  v_ip text;
begin
  if not public.is_owner() then raise exception 'Owner only'; end if;
  update public.ip_restrictions set lifted_at = now(), lifted_by = auth.uid() where id = p_id and lifted_at is null returning ip into v_ip;
  if v_ip is null then raise exception 'That flag was already lifted'; end if;
  delete from public.ip_hits where ip = v_ip;   -- start counting again from zero, so it is not flagged again straight away
  perform public.log_security_event('ip_lifted', 'info', auth.uid(), jsonb_build_object('network', v_ip, 'by', auth.uid()));
end;
$$;
revoke all on function public.owner_lift_ip_restriction(uuid) from public, anon;
grant execute on function public.owner_lift_ip_restriction(uuid) to authenticated;

create or replace function public.owner_list_trusted_ips()
returns table (ip text, note text, created_at timestamptz)
language plpgsql security definer set search_path = public
as $$
begin
  if not public.is_owner() then raise exception 'Owner only'; end if;
  return query select t.ip, t.note, t.created_at from public.trusted_ips t order by t.created_at desc;
end;
$$;
revoke all on function public.owner_list_trusted_ips() from public, anon;
grant execute on function public.owner_list_trusted_ips() to authenticated;

create or replace function public.owner_add_trusted_ip(p_ip text, p_note text)
returns void
language plpgsql security definer set search_path = public
as $$
declare
  v_i inet;
  v_ip text;
begin
  if not public.is_owner() then raise exception 'Owner only'; end if;
  begin
    v_i := trim(coalesce(p_ip, ''))::inet;
  exception when others then
    raise exception 'That does not look like a network address';
  end;
  v_ip := case when family(v_i) = 6 then host(network(set_masklen(v_i, 64))) else host(v_i) end;
  insert into public.trusted_ips (ip, note) values (v_ip, left(trim(coalesce(p_note, '')), 100)) on conflict (ip) do update set note = excluded.note;
  update public.ip_restrictions set lifted_at = now(), lifted_by = auth.uid() where ip = v_ip and lifted_at is null;
  perform public.log_security_event('trusted_network_added', 'info', auth.uid(), jsonb_build_object('network', v_ip, 'note', left(trim(coalesce(p_note, '')), 100)));
end;
$$;
revoke all on function public.owner_add_trusted_ip(text, text) from public, anon;
grant execute on function public.owner_add_trusted_ip(text, text) to authenticated;

create or replace function public.owner_remove_trusted_ip(p_ip text)
returns void
language plpgsql security definer set search_path = public
as $$
begin
  if not public.is_owner() then raise exception 'Owner only'; end if;
  delete from public.trusted_ips where ip = p_ip;
  perform public.log_security_event('trusted_network_removed', 'info', auth.uid(), jsonb_build_object('network', p_ip));
end;
$$;
revoke all on function public.owner_remove_trusted_ip(text) from public, anon;
grant execute on function public.owner_remove_trusted_ip(text) to authenticated;

create or replace function public.owner_list_security_events(p_limit integer default 50, p_offset integer default 0, p_kind text default null)
returns table (id bigint, created_at timestamptz, kind text, severity text, username text, ip text, detail jsonb)
language plpgsql security definer set search_path = public
as $$
begin
  if not public.is_owner() then raise exception 'Owner only'; end if;
  return query
    select e.id, e.created_at, e.kind, e.severity, p.username::text, e.ip, e.detail
    from public.security_events e left join public.profiles p on p.id = e.user_id
    where p_kind is null or p_kind = '' or e.kind = p_kind
    order by e.created_at desc, e.id desc
    limit greatest(least(coalesce(p_limit, 50), 200), 1) offset greatest(coalesce(p_offset, 0), 0);
end;
$$;
revoke all on function public.owner_list_security_events(integer, integer, text) from public, anon;
grant execute on function public.owner_list_security_events(integer, integer, text) to authenticated;

-- Owner only: what the database sees for the network of YOUR request. Use it once on the live site (from your phone, on the
-- campus Wi-Fi and on mobile data) to check that addresses are being read correctly.
create or replace function public.owner_network_check()
returns table (network text, header_names text)
language plpgsql security definer set search_path = public
as $$
declare
  h jsonb;
begin
  if not public.is_owner() then raise exception 'Owner only'; end if;
  begin
    h := nullif(current_setting('request.headers', true), '')::jsonb;
  exception when others then
    h := null;
  end;
  return query select coalesce(public.request_ip(), 'not found'), coalesce((select string_agg(k, ', ' order by k) from jsonb_object_keys(coalesce(h, '{}'::jsonb)) k where k in ('cf-connecting-ip', 'x-real-ip', 'x-forwarded-for')), 'none of the address headers');
end;
$$;
revoke all on function public.owner_network_check() from public, anon;
grant execute on function public.owner_network_check() to authenticated;

-- ---------------------------------------------------------------------------
-- Existing functions, changed (everything else in them is exactly as before)
-- ---------------------------------------------------------------------------
-- Gifts: lock sender and receiver first (the race fix), and the network slow-down.
CREATE OR REPLACE FUNCTION public.gift_points(p_recipient text, p_amount integer)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_sender uuid := auth.uid();
  v_recipient uuid;
  v_recipient_name text;
  v_recipient_suspended boolean;
  v_balance integer;
  v_gift uuid;
  v_tz text;
  v_day_start timestamptz;
  v_max_count integer;
  v_max_points integer;
  v_recv_count integer;
  v_recv_points integer;
begin
  if v_sender is null then raise exception 'Sign in to gift points'; end if;
  if (select suspended from public.profiles where id = v_sender) then raise exception 'Your account is suspended'; end if;
  if p_amount is null or p_amount < 1 then raise exception 'Gift at least 1 point'; end if;

  select id, username, suspended into v_recipient, v_recipient_name, v_recipient_suspended
    from public.profiles where lower(username) = lower(trim(p_recipient));
  if v_recipient is null then raise exception 'No student with that username'; end if;
  if v_recipient = v_sender then raise exception 'You cannot gift points to yourself'; end if;
  if v_recipient_suspended then raise exception 'That student cannot receive points right now'; end if;

  if not public.guard_sensitive_action('gift') then raise exception 'Too many attempts from this network. Please wait a little and try again.'; end if;

  -- Lock the sender and the receiver (always in the same order) BEFORE reading the receiving limits. Without this, several
  -- students gifting the same person at the same moment could each pass the limit check and together go over it.
  perform 1 from public.profiles where id in (v_sender, v_recipient) order by id for update;

  -- Limits on how much one student can receive per day (stops people pooling points to buy things).
  select coalesce((select value from public.app_settings where key = 'timezone'), 'UTC') into v_tz;
  v_day_start := date_trunc('day', now() at time zone v_tz) at time zone v_tz;
  v_max_count := coalesce((select nullif(value, '')::integer from public.app_settings where key = 'gift_max_received_per_day'), 3);
  v_max_points := coalesce((select nullif(value, '')::integer from public.app_settings where key = 'gift_max_points_per_day'), 50);
  select count(*), coalesce(sum(points), 0) into v_recv_count, v_recv_points
    from public.gifts where recipient_id = v_recipient and created_at >= v_day_start;
  if v_recv_count >= v_max_count then raise exception 'That student cannot receive more gifts today'; end if;
  if v_recv_points + p_amount > v_max_points then
    raise exception 'That student can only receive % more points today', greatest(0, v_max_points - v_recv_points);
  end if;

  select coalesce(sum(amount), 0) into v_balance from public.points_transactions where user_id = v_sender;
  if v_balance < p_amount then raise exception 'Not enough Crumb Points'; end if;

  insert into public.gifts (sender_id, recipient_id, points) values (v_sender, v_recipient, p_amount)
    returning id into v_gift;
  insert into public.points_transactions (user_id, amount, kind, note)
    values (v_sender, -p_amount, 'gift_sent', 'Gift to ' || v_recipient_name);
  insert into public.points_transactions (user_id, amount, kind, note)
    values (v_recipient, p_amount, 'gift_received', 'Gift from a friend');
  return v_gift;
end;
$function$;

-- Find a Friend invite claims: network slow-down, and the inviter is locked so the caps cannot be passed by simultaneous joins.
CREATE OR REPLACE FUNCTION public.claim_referral(p_code text)
 RETURNS TABLE(awarded_points integer, referrer_nickname text, result text)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
#variable_conflict use_column
declare
  v_user uuid := auth.uid();
  v_campaign uuid;
  v_referrer uuid;
  v_points integer;
  v_cap integer;
  v_daily integer;
  v_lifetime integer;
  v_tz text;
  v_day_start timestamptz;
  v_name text;
begin
  if v_user is null then raise exception 'Sign in first'; end if;
  if (select suspended from public.profiles where id = v_user) then raise exception 'Your account is suspended'; end if;

  if not public.guard_sensitive_action('referral') then
    return query select 0, null::text, 'slow_down'::text;
    return;
  end if;

  v_campaign := public.live_find_friend_id();
  if v_campaign is null then
    perform public.log_friend_scan(v_campaign, v_referrer, v_user, 'no_event');
    return query select 0, null::text, 'no_event'::text;
    return;
  end if;

  select pl.user_id into v_referrer from public.find_friend_players pl
    where pl.campaign_id = v_campaign and pl.code = lower(trim(coalesce(p_code, '')));
  if v_referrer is null or (select suspended from public.profiles where id = v_referrer) then
    perform public.log_friend_scan(v_campaign, v_referrer, v_user, 'invalid');
    return query select 0, null::text, 'invalid'::text;
    return;
  end if;
  perform 1 from public.profiles where id = v_referrer for update;
  select username into v_name from public.profiles where id = v_referrer;
  if v_referrer = v_user then
    perform public.log_friend_scan(v_campaign, v_referrer, v_user, 'self');
    return query select 0, v_name, 'self'::text;
    return;
  end if;
  -- Permanent record: this person has been invited before (in this event or an earlier one).
  if exists (select 1 from public.find_friend_referrals where referred_id = v_user) then
    perform public.log_friend_scan(v_campaign, v_referrer, v_user, 'already_referred');
    return query select 0, v_name, 'already_referred'::text;
    return;
  end if;

  select points_per_scan, referral_cap, daily_limit, lifetime_limit into v_points, v_cap, v_daily, v_lifetime
    from public.campaigns where id = v_campaign;
  select coalesce((select value from public.app_settings where key = 'timezone'), 'UTC') into v_tz;
  v_day_start := date_trunc('day', now() at time zone v_tz) at time zone v_tz;

  if (select count(*) from public.find_friend_referrals where campaign_id = v_campaign and referrer_id = v_referrer) >= v_cap
     or (select count(*) from public.find_friend_referrals where referrer_id = v_referrer and created_at >= v_day_start) >= v_daily
     or (select count(*) from public.find_friend_referrals where referrer_id = v_referrer) >= v_lifetime then
    perform public.log_friend_scan(v_campaign, v_referrer, v_user, 'limit');
    return query select 0, v_name, 'limit'::text;
    return;
  end if;

  begin
    insert into public.find_friend_referrals (campaign_id, referrer_id, referred_id, points_awarded) values (v_campaign, v_referrer, v_user, v_points);
  exception when unique_violation then
    perform public.log_friend_scan(v_campaign, v_referrer, v_user, 'already_referred');
    return query select 0, v_name, 'already_referred'::text;
    return;
  end;

  if v_points > 0 then
    insert into public.points_transactions (user_id, amount, kind, note) values (v_referrer, v_points, 'campaign_award', 'Find a Friend');
  end if;
  insert into public.notifications (user_id, title, body, link)
    values (v_referrer, 'Someone joined through your code!', (select username from public.profiles where id = v_user) || ' joined Snacktic. Keep inviting friends.', '/find-a-friend');
  perform public.log_friend_scan(v_campaign, v_referrer, v_user, 'rewarded');
  return query select v_points, v_name, 'rewarded'::text;
end;
$function$;

-- Treasure claims: network slow-down.
CREATE OR REPLACE FUNCTION public.claim_treasure(p_token text)
 RETURNS TABLE(status text, points integer, name text)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
#variable_conflict use_column
declare
  v_user uuid := auth.uid();
  v_code public.treasure_codes%rowtype;
begin
  if v_user is null then raise exception 'Sign in to claim treasure'; end if;
  if (select suspended from public.profiles where id = v_user) then raise exception 'Your account is suspended'; end if;
  if not public.guard_sensitive_action('treasure') then return query select 'slow_down'::text, 0, ''::text; return; end if;
  select * into v_code from public.treasure_codes where token = left(coalesce(p_token, ''), 64) for update;   -- one claim at a time per code
  if not found then return query select 'invalid'::text, 0, ''::text; return; end if;
  if not v_code.active then return query select 'closed'::text, 0, v_code.name; return; end if;
  if exists (select 1 from public.treasure_scans s where s.code_id = v_code.id and s.user_id = v_user) then
    return query select 'already'::text, 0, v_code.name; return;
  end if;
  if v_code.scans >= v_code.max_scans then return query select 'too_late'::text, 0, v_code.name; return; end if;

  insert into public.treasure_scans (code_id, user_id, points_awarded) values (v_code.id, v_user, v_code.points);
  update public.treasure_codes set scans = scans + 1 where id = v_code.id;
  insert into public.points_transactions (user_id, amount, kind, note) values (v_user, v_code.points, 'treasure', 'Treasure found: ' || v_code.name);
  return query select 'found'::text, v_code.points, v_code.name;
end;
$function$;

-- Bug reports: network slow-down (on top of the limits that were already there).
CREATE OR REPLACE FUNCTION public.submit_feedback(p_category text, p_title text, p_description text, p_expected text, p_actual text, p_device text, p_browser text, p_version text, p_screenshot text, p_contact text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_user uuid := auth.uid();
  v_id uuid;
begin
  if not public.guard_sensitive_action('feedback') then raise exception 'Too many attempts from this network. Please wait a little and try again.'; end if;
  if p_category not in ('bug', 'feature', 'update', 'other') then raise exception 'Choose what this is about'; end if;
  if length(trim(coalesce(p_title, ''))) < 1 or length(trim(coalesce(p_description, ''))) < 1 then raise exception 'Please fill in the title and the details'; end if;

  -- Simple limits so nobody can flood the inbox: 10 a day per account, 100 an hour for people not signed in.
  if v_user is not null then
    if (select count(*) from public.feedback where user_id = v_user and created_at > now() - interval '1 day') >= 10 then
      raise exception 'You have sent a lot today. Please try again tomorrow';
    end if;
  elsif (select count(*) from public.feedback where user_id is null and created_at > now() - interval '1 hour') >= 100 then
    raise exception 'Too many reports right now. Please try again later';
  end if;

  insert into public.feedback (user_id, category, title, description, expected, actual, device, browser, app_version, contact, screenshot_path)
    values (v_user, p_category, left(trim(p_title), 150), left(trim(p_description), 3000), left(coalesce(p_expected, ''), 1000), left(coalesce(p_actual, ''), 1000),
            left(coalesce(p_device, ''), 300), left(coalesce(p_browser, ''), 300), left(coalesce(p_version, ''), 60), left(coalesce(p_contact, ''), 120),
            nullif(p_screenshot, ''))
    returning id into v_id;

  -- Tell the owner in the app (the bell, and the phone once notifications are set up).
  insert into public.notifications (user_id, title, body, link)
    select p.id, 'New ' || case p_category when 'bug' then 'bug report' when 'feature' then 'feature request' when 'update' then 'update request' else 'message' end,
           left(trim(p_title), 120), ''
    from public.profiles p where p.role = 'owner';
  return v_id;
end;
$function$;

-- Manual point changes by the owner now need a reason and are written to the security log.
CREATE OR REPLACE FUNCTION public.admin_adjust_points(p_username text, p_amount integer, p_note text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_user uuid;
begin
  if not public.is_owner() then raise exception 'Owner only'; end if;
  if p_amount is null or p_amount = 0 then raise exception 'Amount cannot be zero'; end if;
  select id into v_user from public.profiles where lower(username) = lower(trim(p_username));
  if v_user is null then raise exception 'No student with that username'; end if;
  if length(trim(coalesce(p_note, ''))) < 3 then raise exception 'Add a short reason for this change'; end if;
  insert into public.points_transactions (user_id, amount, kind, note)
    values (v_user, p_amount, 'admin_adjustment', left(trim(p_note), 200));
  perform public.log_security_event('manual_adjustment', 'info', v_user, jsonb_build_object('amount', p_amount, 'reason', left(trim(p_note), 200), 'by', auth.uid()));
end;
$function$;

-- ---------------------------------------------------------------------------
-- Bug-report screenshots: anyone may upload, but only with the exact file name the app creates (a random id and a picture type),
-- and the bucket already refuses anything over 500 KB or that is not a picture.
-- ---------------------------------------------------------------------------
drop policy if exists "feedback screenshots insert" on storage.objects;
create policy "feedback screenshots insert" on storage.objects for insert to anon, authenticated
  with check (bucket_id = 'event-images' and name ~ '^feedback/[0-9a-fA-F-]{36}\.(jpg|jpeg|png|webp)$');

-- ---------------------------------------------------------------------------
-- Nightly cleanup also forgets old security records (the log is kept for 180 days; counters for 2 days; flags for 90 days).
-- Everything else in the cleanup is exactly as before.
-- ---------------------------------------------------------------------------
create or replace function public.run_cleanup()
returns jsonb
language plpgsql security definer set search_path = public
as $$
declare
  v_orders_days integer := coalesce(nullif((select value from public.app_settings where key = 'cleanup_orders_days'), '')::integer, 7);
  v_notes_days integer := coalesce(nullif((select value from public.app_settings where key = 'cleanup_notifications_days'), '')::integer, 30);
  v_plays_days integer := coalesce(nullif((select value from public.app_settings where key = 'cleanup_plays_days'), '')::integer, 30);
  v_orders integer;
  v_notes integer;
  v_plays integer;
  v_attempts integer;
begin
  delete from public.redemptions
    where status in ('fulfilled', 'cancelled') and updated_at < now() - make_interval(days => greatest(v_orders_days, 1));
  get diagnostics v_orders = row_count;

  delete from public.notifications where created_at < now() - make_interval(days => greatest(v_notes_days, 1));
  get diagnostics v_notes = row_count;

  delete from public.game_plays where played_at < now() - make_interval(days => greatest(v_plays_days, 2));
  get diagnostics v_plays = row_count;

  delete from public.game_attempts where started_at < now() - interval '7 days';
  get diagnostics v_attempts = row_count;

  delete from public.push_sent where day < current_date - 3;
  delete from public.ad_gates where started_at < now() - interval '2 days';
  delete from public.reward_views where opened_at < now() - interval '60 days';
  delete from public.ip_hits where minute < now() - interval '2 days';
  delete from public.ip_restrictions where created_at < now() - interval '90 days';
  delete from public.security_events where created_at < now() - interval '180 days';

  return jsonb_build_object('orders', v_orders, 'notifications', v_notes, 'game_plays', v_plays, 'game_attempts', v_attempts);
end;
$$;
revoke all on function public.run_cleanup() from public, anon, authenticated;
