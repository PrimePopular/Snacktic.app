-- ============================================================================
-- Update 038, database part (file 041): Find Your Friend with Friend Points (FP).
-- Run once in the Supabase SQL Editor, after 040. Safe to run again.
--
-- The rules (all set by the owner, no code change needed):
--  * The person whose QR pass is scanned earns FP. The person scanning earns nothing from it.
--  * The QR code is a secret code that changes every 30 minutes. A claim is accepted for the current and the previous code.
--    A brand-new person who scans with a normal phone camera is given a ticket that stays good for 3 hours, so signing up
--    does not make them miss it. Nothing is paid until sign-up is finished and the claim is made.
--  * Each scan pays 1, 2 or 3 FP, chosen by the database (the odds are never shown). Invalid or repeated scans never touch the odds.
--  * One person can scan up to 300 others per challenge. One person's pass can be scanned by up to 20 different people
--    (lifetime or per challenge). One scan per pair, ever: if A scans B, B can never scan A back, and A can never scan B again.
--  * FP are only worth something while the challenge is live: they expire the moment it ends.
--  * An account that earns more than 900 FP in one challenge is flagged in the security log.
--  * Top 3 prizes are paid in regular points when the challenge ends (the owner can switch automatic payment off).
-- ============================================================================

-- ---------------------------------------------------------------------------
-- Settings per challenge
-- ---------------------------------------------------------------------------
alter table public.campaigns add column if not exists scan_limit integer not null default 300 check (scan_limit between 1 and 10000);
alter table public.campaigns add column if not exists scanned_by_limit integer not null default 20 check (scanned_by_limit between 1 and 1000);
alter table public.campaigns add column if not exists scanned_by_scope text not null default 'lifetime' check (scanned_by_scope in ('lifetime', 'challenge'));
alter table public.campaigns add column if not exists flag_fp integer not null default 900 check (flag_fp between 1 and 1000000);
alter table public.campaigns add column if not exists code_minutes integer not null default 30 check (code_minutes between 1 and 1440);
alter table public.campaigns add column if not exists ending_soon_hours integer not null default 24 check (ending_soon_hours between 1 and 720);
alter table public.campaigns add column if not exists auto_pay_prizes boolean not null default true;

-- ---------------------------------------------------------------------------
-- Each player has a private secret. The QR code is made from it and the current time slot, so it changes by itself.
-- ---------------------------------------------------------------------------
alter table public.find_friend_players add column if not exists short text;
alter table public.find_friend_players add column if not exists secret text;
update public.find_friend_players
  set secret = replace(gen_random_uuid()::text, '-', ''), short = left(replace(gen_random_uuid()::text, '-', ''), 8)
  where secret is null or short is null;
alter table public.find_friend_players alter column short set not null;
alter table public.find_friend_players alter column secret set not null;
create unique index if not exists find_friend_players_short_key on public.find_friend_players (short);

-- A student may read their own row, but never the secret (that would let them make codes in advance).
revoke select on table public.find_friend_players from anon, authenticated;
grant select (campaign_id, user_id, joined_at, short) on table public.find_friend_players to authenticated;

-- ---------------------------------------------------------------------------
-- The scan record: who was scanned, who scanned, how many FP, from which network.
-- The old rule "each person can be invited once, ever" is replaced by "one scan per pair, ever (whichever of the two scanned first)".
-- ---------------------------------------------------------------------------
alter table public.find_friend_referrals add column if not exists fp integer not null default 0;
alter table public.find_friend_referrals add column if not exists scanner_ip text;
alter table public.find_friend_referrals drop constraint if exists find_friend_referrals_campaign_id_referred_id_key;
drop index if exists public.find_friend_referrals_once_ever;
create index if not exists find_friend_referrals_scanner_idx on public.find_friend_referrals (campaign_id, referred_id);
do $$
begin
  create unique index if not exists find_friend_pair_once on public.find_friend_referrals (least(referrer_id, referred_id), greatest(referrer_id, referred_id));
exception when others then
  raise notice 'Could not add the pair-once index (older data has a pair scanned in both directions). The function still enforces the rule for new scans.';
end $$;

-- ---------------------------------------------------------------------------
-- FP ledger (add-only, like the points history). The balance is the sum, counted only for the live challenge.
-- ---------------------------------------------------------------------------
create table if not exists public.fp_ledger (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  campaign_id uuid not null references public.campaigns (id) on delete cascade,
  amount integer not null check (amount <> 0),
  kind text not null check (kind in ('scan', 'reversal', 'spend', 'adjustment')),
  ref uuid,
  note text not null default '' check (length(note) <= 200),
  created_at timestamptz not null default now()
);
create index if not exists fp_ledger_user_idx on public.fp_ledger (campaign_id, user_id, created_at desc);
alter table public.fp_ledger enable row level security;   -- no policies: read only through the functions below
revoke all on table public.fp_ledger from anon, authenticated;

create or replace function public.fp_ledger_guard()
returns trigger
language plpgsql set search_path = public
as $$
begin
  raise exception 'Friend Points history cannot be changed';
end;
$$;
drop trigger if exists fp_ledger_no_update on public.fp_ledger;
create trigger fp_ledger_no_update before update on public.fp_ledger for each row execute function public.fp_ledger_guard();

create table if not exists public.fp_reversals (
  award_id uuid primary key references public.find_friend_referrals (id) on delete cascade,   -- an award can be reversed only once
  ledger_id uuid not null references public.fp_ledger (id) on delete cascade,
  reversed_by uuid references public.profiles (id) on delete set null,
  reason text not null check (length(reason) between 3 and 200),
  created_at timestamptz not null default now()
);
alter table public.fp_reversals enable row level security;
revoke all on table public.fp_reversals from anon, authenticated;

-- ---------------------------------------------------------------------------
-- Codes. code = player short id (8) + 16 letters/numbers made from the secret and the time slot.
-- ---------------------------------------------------------------------------
create or replace function public.ff_slot(p_minutes integer)
returns bigint
language sql stable set search_path = public
as $$ select floor(extract(epoch from now()) / (greatest(p_minutes, 1) * 60))::bigint; $$;

create or replace function public.ff_token(p_secret text, p_slot bigint)
returns text
language sql immutable set search_path = public
as $$ select substr(encode(sha256(convert_to(p_secret || ':' || p_slot::text, 'UTF8')), 'hex'), 1, 16); $$;

create or replace function public.ff_ticket_mac(p_secret text, p_exp text)
returns text
language sql immutable set search_path = public
as $$ select substr(encode(sha256(convert_to(p_secret || ':ticket:' || p_exp, 'UTF8')), 'hex'), 1, 16); $$;

revoke all on function public.ff_slot(integer), public.ff_token(text, bigint), public.ff_ticket_mac(text, text) from public, anon, authenticated;

-- Who does this code (or ticket) belong to? Null if it is wrong, out of date, or not for this challenge.
create or replace function public.ff_resolve(p_code text, p_campaign uuid)
returns uuid
language plpgsql stable security definer set search_path = public
as $$
declare
  c text := lower(trim(coalesce(p_code, '')));
  pl public.find_friend_players%rowtype;
  v_min integer;
  v_slot bigint;
  v_exp text;
begin
  if p_campaign is null then return null; end if;
  select code_minutes into v_min from public.campaigns where id = p_campaign;
  if v_min is null then return null; end if;

  if length(c) = 35 and left(c, 1) = 't' then
    v_exp := substr(c, 10, 10);
    if v_exp !~ '^[0-9]{10}$' then return null; end if;
    select * into pl from public.find_friend_players where campaign_id = p_campaign and short = substr(c, 2, 8);
    if not found then return null; end if;
    if v_exp::bigint < extract(epoch from now()) then return null; end if;
    if public.ff_ticket_mac(pl.secret, v_exp) <> substr(c, 20, 16) then return null; end if;
    return pl.user_id;
  end if;

  if length(c) <> 24 then return null; end if;
  select * into pl from public.find_friend_players where campaign_id = p_campaign and short = left(c, 8);
  if not found then return null; end if;
  v_slot := public.ff_slot(v_min);
  if substr(c, 9, 16) = public.ff_token(pl.secret, v_slot) or substr(c, 9, 16) = public.ff_token(pl.secret, v_slot - 1) then
    return pl.user_id;
  end if;
  return null;
end;
$$;
revoke all on function public.ff_resolve(text, uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Joining and showing the pass
-- ---------------------------------------------------------------------------
create or replace function public.join_find_a_friend()
returns text
language plpgsql security definer set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  v_campaign uuid;
  v_tries integer := 0;
begin
  if v_user is null then raise exception 'Sign in to join'; end if;
  if (select suspended from public.profiles where id = v_user) then raise exception 'Your account is suspended'; end if;
  v_campaign := public.live_find_friend_id();
  if v_campaign is null then raise exception 'There is no Find a Friend event right now'; end if;

  loop
    begin
      insert into public.find_friend_players (campaign_id, user_id, code, short, secret)
        values (v_campaign, v_user, left(replace(gen_random_uuid()::text, '-', ''), 16), left(replace(gen_random_uuid()::text, '-', ''), 8), replace(gen_random_uuid()::text, '-', ''))
        on conflict (campaign_id, user_id) do nothing;
      exit;
    exception when unique_violation then
      v_tries := v_tries + 1;
      if v_tries > 5 then raise; end if;
    end;
  end loop;
  return 'joined';
end;
$$;
revoke all on function public.join_find_a_friend() from public, anon;
grant execute on function public.join_find_a_friend() to authenticated;

-- The student's current QR code and how many seconds it stays good. The app asks again when the time is up.
create or replace function public.get_my_friend_pass(p_campaign uuid)
returns table (code text, seconds_left integer)
language plpgsql security definer set search_path = public
as $$
declare
  pl public.find_friend_players%rowtype;
  v_min integer;
  v_len bigint;
begin
  if auth.uid() is null then raise exception 'Sign in to join'; end if;
  if p_campaign is distinct from public.live_find_friend_id() then raise exception 'That event is over'; end if;
  select * into pl from public.find_friend_players where campaign_id = p_campaign and user_id = auth.uid();
  if not found then return; end if;
  select code_minutes into v_min from public.campaigns where id = p_campaign;
  v_len := v_min * 60;
  return query select pl.short || public.ff_token(pl.secret, public.ff_slot(v_min)), greatest(1, (v_len - (floor(extract(epoch from now()))::bigint % v_len))::integer);
end;
$$;
revoke all on function public.get_my_friend_pass(uuid) from public, anon;
grant execute on function public.get_my_friend_pass(uuid) to authenticated;

-- Before anyone has signed in: who is inviting? Also hands out a 3-hour ticket so the invite survives sign-up.
drop function if exists public.referral_info(text);
create or replace function public.referral_info(p_code text)
returns table (referrer_name text, event_live boolean, ticket text)
language plpgsql security definer set search_path = public
as $$
declare
  v_campaign uuid := public.live_find_friend_id();
  v_user uuid;
  v_secret text;
  v_short text;
  v_exp text;
begin
  if v_campaign is null then return; end if;
  v_user := public.ff_resolve(p_code, v_campaign);
  if v_user is null then return; end if;
  select pl.secret, pl.short into v_secret, v_short from public.find_friend_players pl where pl.campaign_id = v_campaign and pl.user_id = v_user;
  v_exp := lpad((floor(extract(epoch from now())) + 3 * 3600)::bigint::text, 10, '0');
  return query select (select username::text from public.profiles where id = v_user), true, 't' || v_short || v_exp || public.ff_ticket_mac(v_secret, v_exp);
end;
$$;
revoke all on function public.referral_info(text) from public;
grant execute on function public.referral_info(text) to anon, authenticated;

-- ---------------------------------------------------------------------------
-- How many FP does this scan pay? 1, 2 or 3, chosen here and never shown.
--  * An average student's pass: about 68% / 30% / 2%. A very active student's: about 55% / 37% / 8%.
--    "Active" is the number of different days in the last 14 on which the student earned points.
--  * A 2 or better is guaranteed by the 4th award, and at least once in every 10.
--  * A 3 is only given when the scanner is on a different network from the earlier scanners of this pass.
-- ---------------------------------------------------------------------------
create or replace function public.ff_roll_fp(p_owner uuid, p_campaign uuid, p_ip text)
returns integer
language plpgsql security definer set search_path = public
as $$
declare
  n integer;
  streak integer;
  days integer;
  t numeric;
  p3 numeric;
  p2 numeric;
  x numeric := random();
  v integer;
begin
  select count(*) into n from public.find_friend_referrals where campaign_id = p_campaign and referrer_id = p_owner and fp > 0;
  with r as (
    select fp, row_number() over (order by created_at desc, id desc) as rn
    from public.find_friend_referrals where campaign_id = p_campaign and referrer_id = p_owner and fp > 0
  )
  select coalesce((select min(rn) from r where fp >= 2) - 1, (select count(*) from r)) into streak;
  select count(distinct (created_at at time zone 'UTC')::date) into days
    from public.points_transactions
    where user_id = p_owner and created_at > now() - interval '14 days' and amount > 0 and kind not in ('admin_adjustment', 'gift_received', 'reversal');
  t := least(1, greatest(0, (days - 4) / 6.0));
  p3 := 0.02 + 0.06 * t;
  p2 := 0.30 + 0.07 * t;
  v := case when x < p3 then 3 when x < p3 + p2 then 2 else 1 end;
  if v = 1 and ((n = 3 and streak = 3) or streak >= 9) then v := 2; end if;
  if v = 3 and (p_ip is null or exists (select 1 from public.find_friend_referrals where campaign_id = p_campaign and referrer_id = p_owner and scanner_ip = p_ip)) then v := 2; end if;
  return v;
end;
$$;
revoke all on function public.ff_roll_fp(uuid, uuid, text) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- A scan is claimed: the scanned person earns FP. Every refusal is written to the scan log.
-- awarded_points is kept for the app but is always 0 now, because the scanner earns nothing from this.
-- ---------------------------------------------------------------------------
create or replace function public.claim_referral(p_code text)
returns table (awarded_points integer, referrer_nickname text, result text)
language plpgsql security definer set search_path = public
as $$
#variable_conflict use_column
declare
  v_user uuid := auth.uid();
  v_campaign uuid;
  v_referrer uuid;
  c public.campaigns%rowtype;
  v_name text;
  v_ip text := public.request_ip();
  v_fp integer;
  v_award uuid;
  v_total integer;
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
  select * into c from public.campaigns where id = v_campaign;

  v_referrer := public.ff_resolve(p_code, v_campaign);
  if v_referrer is null or (select suspended from public.profiles where id = v_referrer) then
    perform public.log_friend_scan(v_campaign, null, v_user, 'invalid');
    return query select 0, null::text, 'invalid'::text;
    return;
  end if;

  -- Lock both people (always in the same order) so simultaneous scans cannot pass the limits together.
  perform 1 from public.profiles where id in (v_referrer, v_user) order by id for update;
  select username into v_name from public.profiles where id = v_referrer;

  if v_referrer = v_user then
    perform public.log_friend_scan(v_campaign, v_referrer, v_user, 'self');
    return query select 0, v_name, 'self'::text;
    return;
  end if;

  if exists (select 1 from public.find_friend_referrals where (referrer_id = v_referrer and referred_id = v_user) or (referrer_id = v_user and referred_id = v_referrer)) then
    perform public.log_friend_scan(v_campaign, v_referrer, v_user, 'pair_used');
    return query select 0, v_name, 'pair_used'::text;
    return;
  end if;

  if (select count(*) from public.find_friend_referrals where campaign_id = v_campaign and referred_id = v_user) >= c.scan_limit then
    perform public.log_friend_scan(v_campaign, v_referrer, v_user, 'scan_limit');
    return query select 0, v_name, 'scan_limit'::text;
    return;
  end if;

  if (select count(*) from public.find_friend_referrals where referrer_id = v_referrer and (c.scanned_by_scope = 'lifetime' or campaign_id = v_campaign)) >= c.scanned_by_limit then
    perform public.log_friend_scan(v_campaign, v_referrer, v_user, 'limit');
    return query select 0, v_name, 'limit'::text;
    return;
  end if;

  v_fp := public.ff_roll_fp(v_referrer, v_campaign, v_ip);
  begin
    insert into public.find_friend_referrals (campaign_id, referrer_id, referred_id, points_awarded, fp, scanner_ip)
      values (v_campaign, v_referrer, v_user, 0, v_fp, v_ip) returning id into v_award;
  exception when unique_violation then
    perform public.log_friend_scan(v_campaign, v_referrer, v_user, 'pair_used');
    return query select 0, v_name, 'pair_used'::text;
    return;
  end;

  insert into public.fp_ledger (user_id, campaign_id, amount, kind, ref, note) values (v_referrer, v_campaign, v_fp, 'scan', v_award, 'Pass scanned');
  insert into public.notifications (user_id, title, body, link)
    values (v_referrer, 'Someone found you!', (select username from public.profiles where id = v_user) || ' scanned your pass. You earned ' || v_fp || ' Friend ' || case when v_fp = 1 then 'Point' else 'Points' end || '.', '/find-a-friend');
  perform public.log_friend_scan(v_campaign, v_referrer, v_user, 'rewarded');

  select coalesce(sum(amount), 0) into v_total from public.fp_ledger where user_id = v_referrer and campaign_id = v_campaign and kind in ('scan', 'reversal');
  if v_total > c.flag_fp and not exists (select 1 from public.security_events where kind = 'fp_flagged' and user_id = v_referrer and detail ->> 'campaign' = v_campaign::text) then
    perform public.log_security_event('fp_flagged', 'alert', v_referrer, jsonb_build_object('campaign', v_campaign, 'fp', v_total, 'limit', c.flag_fp));
  end if;

  return query select 0, v_name, 'rewarded'::text;
end;
$$;
revoke all on function public.claim_referral(text) from public, anon;
grant execute on function public.claim_referral(text) to authenticated;

-- ---------------------------------------------------------------------------
-- What the student sees
-- ---------------------------------------------------------------------------
-- FP balance. Only the live challenge counts: the moment it ends, FP are worth nothing and this returns no row.
create or replace function public.my_fp_summary()
returns table (campaign_id uuid, campaign_name text, balance integer, earned integer, ends_at timestamptz, ending_soon boolean)
language plpgsql stable security definer set search_path = public
as $$
declare
  v uuid := public.live_find_friend_id();
begin
  if auth.uid() is null or v is null then return; end if;
  return query
    select c.id, c.name::text,
           coalesce((select sum(l.amount) from public.fp_ledger l where l.user_id = auth.uid() and l.campaign_id = c.id), 0)::integer,
           coalesce((select sum(l.amount) from public.fp_ledger l where l.user_id = auth.uid() and l.campaign_id = c.id and l.kind in ('scan', 'reversal')), 0)::integer,
           c.ends_at,
           now() >= c.ends_at - make_interval(hours => c.ending_soon_hours)
    from public.campaigns c where c.id = v;
end;
$$;
revoke all on function public.my_fp_summary() from public, anon;
grant execute on function public.my_fp_summary() to authenticated;

drop function if exists public.my_found_friends();
create or replace function public.my_found_friends()
returns table (friend_name text, found_at timestamptz, fp integer)
language plpgsql security definer set search_path = public
as $$
#variable_conflict use_column
declare
  v_campaign uuid := public.live_find_friend_id();
begin
  if auth.uid() is null or v_campaign is null then return; end if;
  return query
    select p.username::text, r.created_at, r.fp
    from public.find_friend_referrals r
    join public.profiles p on p.id = r.referred_id
    where r.campaign_id = v_campaign and r.referrer_id = auth.uid()
    order by r.created_at desc;
end;
$$;
revoke all on function public.my_found_friends() from public, anon;
grant execute on function public.my_found_friends() to authenticated;

-- Leaderboard: ranked by FP earned in the challenge (earliest to reach it wins a tie).
drop function if exists public.find_friend_leaderboard(uuid);
create or replace function public.find_friend_leaderboard(p_campaign uuid)
returns table (place bigint, player_name text, found_count bigint, fp_total bigint)
language plpgsql security definer set search_path = public
as $$
#variable_conflict use_column
begin
  if auth.uid() is null then raise exception 'Sign in to see the leaderboard'; end if;
  if p_campaign is distinct from public.live_find_friend_id() and not public.is_owner() then
    raise exception 'That event is over';
  end if;
  return query
    select row_number() over (order by sum(l.amount) desc, min(l.created_at) asc), p.username::text,
           (select count(*) from public.find_friend_referrals f where f.campaign_id = p_campaign and f.referrer_id = p.id),
           sum(l.amount)::bigint
    from public.fp_ledger l
    join public.profiles p on p.id = l.user_id
    where l.campaign_id = p_campaign and l.kind in ('scan', 'reversal')
    group by p.id, p.username
    having sum(l.amount) > 0
    order by 1
    limit 20;
end;
$$;
revoke all on function public.find_friend_leaderboard(uuid) from public, anon;
grant execute on function public.find_friend_leaderboard(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Owner: start, settings, overview
-- ---------------------------------------------------------------------------
drop function if exists public.owner_start_find_a_friend(text, integer, integer, integer, integer, timestamptz, integer, integer);
create or replace function public.owner_start_find_a_friend(p_name text, p_first integer, p_second integer, p_third integer, p_ends_at timestamptz)
returns uuid
language plpgsql security definer set search_path = public
as $$
declare v_id uuid;
begin
  if not public.is_owner() then raise exception 'Owner only'; end if;
  if p_ends_at is null or p_ends_at <= now() then raise exception 'Choose an end time in the future'; end if;
  if coalesce(p_first, 0) < 0 or coalesce(p_second, 0) < 0 or coalesce(p_third, 0) < 0 or coalesce(p_first, 0) > 1000 or coalesce(p_second, 0) > 1000 or coalesce(p_third, 0) > 1000 then
    raise exception 'Prizes must be 0 to 1000 points';
  end if;
  update public.campaigns set active = false where kind = 'find_a_friend' and active;
  insert into public.campaigns (name, description, kind, starts_at, ends_at, active, points_per_scan, prize_first, prize_second, prize_third)
    values (left(coalesce(nullif(trim(p_name), ''), 'Find Your Friend'), 120), '', 'find_a_friend', now(), p_ends_at, true, 0, coalesce(p_first, 0), coalesce(p_second, 0), coalesce(p_third, 0))
    returning id into v_id;
  perform public.log_security_event('challenge_started', 'info', auth.uid(), jsonb_build_object('campaign', v_id, 'ends_at', p_ends_at));
  return v_id;
end;
$$;
revoke all on function public.owner_start_find_a_friend(text, integer, integer, integer, timestamptz) from public, anon;
grant execute on function public.owner_start_find_a_friend(text, integer, integer, integer, timestamptz) to authenticated;

create or replace function public.owner_set_find_friend_rules(p_campaign uuid, p_scan_limit integer, p_scanned_by integer, p_scope text, p_flag_fp integer, p_code_minutes integer, p_ending_soon_hours integer, p_auto_pay boolean)
returns void
language plpgsql security definer set search_path = public
as $$
begin
  if not public.is_owner() then raise exception 'Owner only'; end if;
  if p_scan_limit is null or p_scan_limit < 1 or p_scan_limit > 10000 then raise exception 'Scan limit must be 1 to 10000'; end if;
  if p_scanned_by is null or p_scanned_by < 1 or p_scanned_by > 1000 then raise exception 'People per pass must be 1 to 1000'; end if;
  if p_scope not in ('lifetime', 'challenge') then raise exception 'Choose lifetime or per challenge'; end if;
  if p_flag_fp is null or p_flag_fp < 1 then raise exception 'The flag amount must be at least 1'; end if;
  if p_code_minutes is null or p_code_minutes < 1 or p_code_minutes > 1440 then raise exception 'The code can change every 1 to 1440 minutes'; end if;
  if p_ending_soon_hours is null or p_ending_soon_hours < 1 or p_ending_soon_hours > 720 then raise exception 'The ending soon notice is 1 to 720 hours'; end if;
  update public.campaigns set scan_limit = p_scan_limit, scanned_by_limit = p_scanned_by, scanned_by_scope = p_scope, flag_fp = p_flag_fp,
    code_minutes = p_code_minutes, ending_soon_hours = p_ending_soon_hours, auto_pay_prizes = coalesce(p_auto_pay, true)
    where id = p_campaign and kind = 'find_a_friend';
  if not found then raise exception 'Event not found'; end if;
  perform public.log_security_event('challenge_rules_changed', 'info', auth.uid(), jsonb_build_object('campaign', p_campaign, 'scan_limit', p_scan_limit, 'scanned_by', p_scanned_by, 'scope', p_scope, 'flag_fp', p_flag_fp, 'code_minutes', p_code_minutes, 'auto_pay', coalesce(p_auto_pay, true)));
end;
$$;
revoke all on function public.owner_set_find_friend_rules(uuid, integer, integer, text, integer, integer, integer, boolean) from public, anon;
grant execute on function public.owner_set_find_friend_rules(uuid, integer, integer, text, integer, integer, integer, boolean) to authenticated;

drop function if exists public.owner_find_friend_overview();
create or replace function public.owner_find_friend_overview()
returns table (campaign_id uuid, campaign_name text, is_active boolean, is_live boolean, starts_at timestamptz, ends_at timestamptz,
               prize_first integer, prize_second integer, prize_third integer, prizes_paid boolean, players bigint, scans bigint, fp_given bigint,
               scan_limit integer, scanned_by_limit integer, scanned_by_scope text, flag_fp integer, code_minutes integer, ending_soon_hours integer, auto_pay_prizes boolean)
language plpgsql security definer set search_path = public
as $$
#variable_conflict use_column
begin
  if not public.is_owner() then raise exception 'Owner only'; end if;
  return query
    select c.id, c.name::text, c.active, (c.active and now() >= c.starts_at and now() < c.ends_at), c.starts_at, c.ends_at,
           c.prize_first, c.prize_second, c.prize_third, c.prizes_paid,
           (select count(*) from public.find_friend_players pl where pl.campaign_id = c.id),
           (select count(*) from public.find_friend_referrals rf where rf.campaign_id = c.id),
           coalesce((select sum(l.amount) from public.fp_ledger l where l.campaign_id = c.id and l.kind in ('scan', 'reversal')), 0)::bigint,
           c.scan_limit, c.scanned_by_limit, c.scanned_by_scope::text, c.flag_fp, c.code_minutes, c.ending_soon_hours, c.auto_pay_prizes
    from public.campaigns c
    where c.kind = 'find_a_friend'
    order by c.starts_at desc
    limit 10;
end;
$$;
revoke all on function public.owner_find_friend_overview() from public, anon;
grant execute on function public.owner_find_friend_overview() to authenticated;

-- The analytics line now counts FP given.
create or replace function public.admin_friend_analytics()
returns table (campaign text, invites bigint, inviters bigint, points_paid bigint)
language plpgsql stable security definer set search_path = public
as $$
begin
  if not public.is_owner() then raise exception 'Owner only'; end if;
  return query
    select c.name::text, count(f.id)::bigint, count(distinct f.referrer_id)::bigint, coalesce(sum(f.points_awarded + f.fp), 0)::bigint
    from public.campaigns c left join public.find_friend_referrals f on f.campaign_id = c.id
    group by c.id, c.name order by max(f.created_at) desc nulls last, c.name;
end;
$$;

-- Owner: recent scans of a challenge, so a bad one can be found and reversed; and the accounts over the FP flag.
create or replace function public.owner_friend_awards(p_campaign uuid, p_username text default null, p_limit integer default 40)
returns table (id uuid, at timestamptz, owner_name text, scanner_name text, fp integer, reversed boolean)
language plpgsql security definer set search_path = public
as $$
begin
  if not public.is_owner() then raise exception 'Owner only'; end if;
  return query
    select f.id, f.created_at, o.username::text, s.username::text, f.fp, exists (select 1 from public.fp_reversals r where r.award_id = f.id)
    from public.find_friend_referrals f
    join public.profiles o on o.id = f.referrer_id
    join public.profiles s on s.id = f.referred_id
    where f.campaign_id = p_campaign and (coalesce(trim(p_username), '') = '' or lower(o.username) = lower(trim(p_username)) or lower(s.username) = lower(trim(p_username)))
    order by f.created_at desc
    limit greatest(least(coalesce(p_limit, 40), 200), 1);
end;
$$;
revoke all on function public.owner_friend_awards(uuid, text, integer) from public, anon;
grant execute on function public.owner_friend_awards(uuid, text, integer) to authenticated;

create or replace function public.owner_fp_flags(p_campaign uuid)
returns table (username text, fp bigint)
language plpgsql security definer set search_path = public
as $$
declare
  v_limit integer;
begin
  if not public.is_owner() then raise exception 'Owner only'; end if;
  select flag_fp into v_limit from public.campaigns where id = p_campaign;
  return query
    select p.username::text, sum(l.amount)::bigint
    from public.fp_ledger l join public.profiles p on p.id = l.user_id
    where l.campaign_id = p_campaign and l.kind in ('scan', 'reversal')
    group by p.id, p.username having sum(l.amount) > coalesce(v_limit, 900)
    order by 2 desc;
end;
$$;
revoke all on function public.owner_fp_flags(uuid) from public, anon;
grant execute on function public.owner_fp_flags(uuid) to authenticated;

-- Owner: take back one award. The FP are removed with a recorded reason and the owner's name; the pair stays used.
-- The FP balance is allowed to go below zero.
create or replace function public.owner_reverse_fp_award(p_award uuid, p_reason text)
returns void
language plpgsql security definer set search_path = public
as $$
declare
  f public.find_friend_referrals%rowtype;
  v_reason text := left(trim(coalesce(p_reason, '')), 200);
  v_ledger uuid;
begin
  if not public.is_owner() then raise exception 'Owner only'; end if;
  if length(v_reason) < 3 then raise exception 'Add a short reason for this reversal'; end if;
  select * into f from public.find_friend_referrals where id = p_award for update;
  if not found then raise exception 'Scan not found'; end if;
  if f.fp <= 0 then raise exception 'That scan paid no Friend Points'; end if;
  if exists (select 1 from public.fp_reversals where award_id = p_award) then raise exception 'That scan was already reversed'; end if;
  insert into public.fp_ledger (user_id, campaign_id, amount, kind, ref, note) values (f.referrer_id, f.campaign_id, -f.fp, 'reversal', p_award, left('Reversal: ' || v_reason, 200)) returning id into v_ledger;
  insert into public.fp_reversals (award_id, ledger_id, reversed_by, reason) values (p_award, v_ledger, auth.uid(), v_reason);
  perform public.log_security_event('fp_reversal', 'alert', f.referrer_id, jsonb_build_object('award', p_award, 'fp', -f.fp, 'reason', v_reason, 'by', auth.uid()));
end;
$$;
revoke all on function public.owner_reverse_fp_award(uuid, text) from public, anon;
grant execute on function public.owner_reverse_fp_award(uuid, text) to authenticated;

-- ---------------------------------------------------------------------------
-- Top 3 prizes, paid in regular points. Ranked by FP earned (earliest to reach it wins a tie).
-- Runs by itself every 10 minutes after the challenge ends (when automatic payment is on), or by the owner's button.
-- If one of the top 3 is flagged for unnatural earning, nothing is paid automatically and the owner is told in the log.
-- ---------------------------------------------------------------------------
create or replace function public.ff_pay_prizes(p_campaign uuid, p_automatic boolean)
returns integer
language plpgsql security definer set search_path = public
as $$
declare
  v_c public.campaigns%rowtype;
  r record;
  v_amount integer;
  v_paid integer := 0;
begin
  select * into v_c from public.campaigns where id = p_campaign and kind = 'find_a_friend' for update;
  if not found then raise exception 'Event not found'; end if;
  if v_c.prizes_paid then
    if p_automatic then return 0; end if;
    raise exception 'Prizes were already paid';
  end if;

  if p_automatic and exists (
    select 1 from (
      select l.user_id from public.fp_ledger l where l.campaign_id = p_campaign and l.kind in ('scan', 'reversal')
      group by l.user_id having sum(l.amount) > 0 order by sum(l.amount) desc, min(l.created_at) asc limit 3
    ) top3
    where exists (select 1 from public.security_events e where e.kind = 'fp_flagged' and e.user_id = top3.user_id and e.detail ->> 'campaign' = p_campaign::text)
  ) then
    if not exists (select 1 from public.security_events where kind = 'prize_held' and detail ->> 'campaign' = p_campaign::text) then
      perform public.log_security_event('prize_held', 'alert', null, jsonb_build_object('campaign', p_campaign, 'why', 'a top 3 account is flagged; review, then pay with the button'));
    end if;
    return 0;
  end if;

  for r in
    select row_number() over (order by sum(l.amount) desc, min(l.created_at) asc) as place, l.user_id as uid
    from public.fp_ledger l
    where l.campaign_id = p_campaign and l.kind in ('scan', 'reversal')
    group by l.user_id
    having sum(l.amount) > 0
    order by 1
    limit 3
  loop
    v_amount := case r.place when 1 then v_c.prize_first when 2 then v_c.prize_second else v_c.prize_third end;
    if v_amount > 0 then
      insert into public.points_transactions (user_id, amount, kind, note) values (r.uid, v_amount, 'campaign_award', 'Find Your Friend prize');
      insert into public.notifications (user_id, title, body, link)
        values (r.uid, 'You won a Find Your Friend prize!', 'You finished in place ' || r.place || ' and earned ' || v_amount || ' Crumb Points.', '/rewards');
      v_paid := v_paid + 1;
    end if;
  end loop;

  update public.campaigns set prizes_paid = true where id = p_campaign;
  perform public.log_security_event('prizes_paid', 'info', case when p_automatic then null else auth.uid() end, jsonb_build_object('campaign', p_campaign, 'automatic', p_automatic, 'paid', v_paid));
  return v_paid;
end;
$$;
revoke all on function public.ff_pay_prizes(uuid, boolean) from public, anon, authenticated;

create or replace function public.owner_pay_find_friend_prizes(p_campaign uuid)
returns integer
language plpgsql security definer set search_path = public
as $$
begin
  if not public.is_owner() then raise exception 'Owner only'; end if;
  return public.ff_pay_prizes(p_campaign, false);
end;
$$;
revoke all on function public.owner_pay_find_friend_prizes(uuid) from public, anon;
grant execute on function public.owner_pay_find_friend_prizes(uuid) to authenticated;

create or replace function public.pay_due_find_friend_prizes()
returns integer
language plpgsql security definer set search_path = public
as $$
declare
  c record;
  v_total integer := 0;
begin
  for c in select id from public.campaigns where kind = 'find_a_friend' and ends_at <= now() and not prizes_paid and auto_pay_prizes loop
    v_total := v_total + public.ff_pay_prizes(c.id, true);
  end loop;
  return v_total;
end;
$$;
revoke all on function public.pay_due_find_friend_prizes() from public, anon, authenticated;

do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule('snacktic-friend-prizes', '*/10 * * * *', 'select public.pay_due_find_friend_prizes()');
  end if;
end $$;
