-- Update 042: the regular invite link.
-- Every student has a personal link. When a brand-new person opens it and finishes signing up, the person who shared it earns
-- regular Crumb Points (1 by default, the owner can set 1 to 3), for up to 500 joiners (the owner can change the limit).
-- This is separate from Find Your Friend and never gives Friend Points.
--
-- WHAT THIS FILE CHANGES IN YOUR DATA: it adds one empty column to profiles ("invite_code", filled in the first time a student
-- opens their invite card), creates new tables, and widens the allowed kinds of points history by one ("referral"). No existing
-- row is changed or deleted. Safe to run more than once.

alter table public.profiles add column if not exists invite_code text;
create unique index if not exists profiles_invite_code_key on public.profiles (invite_code) where invite_code is not null;

alter table public.points_transactions drop constraint if exists points_transactions_kind_check;
alter table public.points_transactions add constraint points_transactions_kind_check check (kind in
  ('game_award', 'campaign_award', 'gift_sent', 'gift_received', 'redemption', 'admin_adjustment', 'ad_view', 'game_retry', 'game_purchase',
   'game_speed', 'treasure', 'signup_bonus', 'daily_login', 'event_view', 'tour', 'reversal', 'referral'));

create table if not exists public.invite_settings (
  id boolean primary key default true check (id),
  enabled boolean not null default true,
  points integer not null default 1 check (points between 1 and 3),
  joiner_cap integer not null default 500 check (joiner_cap between 1 and 100000),
  new_account_days integer not null default 2 check (new_account_days between 1 and 30)   -- how new an account must be to count as "joined"
);
insert into public.invite_settings (id) values (true) on conflict (id) do nothing;

-- One row per person who joined through a link. The primary key means a person counts for one inviter only (the first wins).
create table if not exists public.invites (
  referred_id uuid primary key references public.profiles (id) on delete cascade,
  referrer_id uuid not null references public.profiles (id) on delete cascade,
  points integer not null,
  created_at timestamptz not null default now(),
  check (referrer_id <> referred_id)
);
create index if not exists invites_referrer_idx on public.invites (referrer_id);

alter table public.invite_settings enable row level security;
alter table public.invites enable row level security;
revoke all on public.invite_settings, public.invites from anon, authenticated;

-- My link code (made the first time it is asked for) and how many people joined with it.
create or replace function public.my_invite()
returns jsonb
language plpgsql security definer set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  v_code text;
  s public.invite_settings%rowtype;
  v_try integer := 0;
begin
  if v_user is null then raise exception 'Sign in first'; end if;
  select * into s from public.invite_settings limit 1;
  select invite_code into v_code from public.profiles where id = v_user;
  while v_code is null and v_try < 8 loop
    v_try := v_try + 1;
    begin
      update public.profiles
        set invite_code = (select string_agg(substr('abcdefghjkmnpqrstuvwxyz23456789', 1 + floor(random() * 31)::int, 1), '') from generate_series(1, 8))
        where id = v_user and invite_code is null
        returning invite_code into v_code;
      if v_code is null then select invite_code into v_code from public.profiles where id = v_user; end if;
    exception when unique_violation then
      v_code := null;   -- the same code was picked by someone else: try another
    end;
  end loop;
  if v_code is null then raise exception 'Something went wrong. Please try again.'; end if;
  return jsonb_build_object('code', v_code, 'enabled', s.enabled,
    'joined', (select count(*) from public.invites where referrer_id = v_user), 'cap', s.joiner_cap);
end;
$$;
revoke all on function public.my_invite() from public, anon;
grant execute on function public.my_invite() to authenticated;

-- For the page a new person lands on: who invited them. Shows a nickname only.
create or replace function public.invite_info(p_code text)
returns text
language sql stable security definer set search_path = public
as $$
  select p.username from public.profiles p
  where p.invite_code = lower(trim(p_code)) and not p.suspended
    and (select enabled from public.invite_settings limit 1);
$$;
revoke all on function public.invite_info(text) from public;
grant execute on function public.invite_info(text) to anon, authenticated;

-- After sign-up or sign-in: credit the person who shared the link. Returns one of
-- rewarded, invalid, self, already, not_new, limit, off, slow_down. Nothing is paid twice.
create or replace function public.claim_invite(p_code text)
returns text
language plpgsql security definer set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  s public.invite_settings%rowtype;
  v_referrer uuid;
  v_created timestamptz;
begin
  if v_user is null then raise exception 'Sign in first'; end if;
  select * into s from public.invite_settings limit 1;
  if not s.enabled then return 'off'; end if;
  if (select suspended from public.profiles where id = v_user) then return 'invalid'; end if;

  select id into v_referrer from public.profiles where invite_code = lower(trim(p_code)) and not suspended;
  if v_referrer is null then return 'invalid'; end if;
  if v_referrer = v_user then return 'self'; end if;
  if exists (select 1 from public.invites where referred_id = v_user) then return 'already'; end if;

  select created_at into v_created from public.profiles where id = v_user;
  if v_created < now() - make_interval(days => s.new_account_days) then return 'not_new'; end if;

  if not public.guard_sensitive_action('invite') then return 'slow_down'; end if;

  -- Lock the inviter, so two people joining at the same moment cannot push them past the limit.
  perform 1 from public.profiles where id = v_referrer for update;
  if (select count(*) from public.invites where referrer_id = v_referrer) >= s.joiner_cap then return 'limit'; end if;

  begin
    insert into public.invites (referred_id, referrer_id, points) values (v_user, v_referrer, s.points);
  exception when unique_violation then
    return 'already';   -- the same person claimed at the same moment
  end;
  insert into public.points_transactions (user_id, amount, kind, note) values (v_referrer, s.points, 'referral', 'A friend joined with your link');
  return 'rewarded';
end;
$$;
revoke all on function public.claim_invite(text) from public, anon;
grant execute on function public.claim_invite(text) to authenticated;

-- Owner tools.
create or replace function public.owner_get_invites()
returns jsonb
language plpgsql stable security definer set search_path = public
as $$
begin
  if not public.is_owner() then raise exception 'Owner only'; end if;
  return jsonb_build_object(
    'settings', (select to_jsonb(s) from public.invite_settings s limit 1),
    'joined', (select count(*) from public.invites),
    'points_paid', (select coalesce(sum(points), 0) from public.invites),
    'top', coalesce((select jsonb_agg(jsonb_build_object('name', t.username, 'joined', t.n) order by t.n desc)
                     from (select p.username, count(*) as n from public.invites i join public.profiles p on p.id = i.referrer_id
                           group by p.username order by n desc limit 10) t), '[]'::jsonb));
end;
$$;
revoke all on function public.owner_get_invites() from public, anon;
grant execute on function public.owner_get_invites() to authenticated;

create or replace function public.owner_set_invites(p_enabled boolean, p_points integer, p_cap integer, p_days integer)
returns void
language plpgsql security definer set search_path = public
as $$
begin
  if not public.is_owner() then raise exception 'Owner only'; end if;
  if p_points not between 1 and 3 then raise exception 'Points per joiner must be 1, 2 or 3'; end if;
  if p_cap not between 1 and 100000 then raise exception 'The joiner limit must be from 1 to 100000'; end if;
  if p_days not between 1 and 30 then raise exception 'New account days must be from 1 to 30'; end if;
  update public.invite_settings set enabled = p_enabled, points = p_points, joiner_cap = p_cap, new_account_days = p_days;
  perform public.log_security_event('invite_settings', 'info', auth.uid(),
    jsonb_build_object('enabled', p_enabled, 'points', p_points, 'cap', p_cap, 'days', p_days));
end;
$$;
revoke all on function public.owner_set_invites(boolean, integer, integer, integer) from public, anon;
grant execute on function public.owner_set_invites(boolean, integer, integer, integer) to authenticated;
