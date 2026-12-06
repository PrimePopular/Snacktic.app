-- Update 041: Page X.
-- A surprise half-price market for regular students. Every student has an invisible engagement meter. When it is full, a small
-- icon appears; it opens a market of the regular rewards the admin ticked "Available for Page X", each at half the regular price
-- (rounded down, never below 1). A purchase through Page X fully resets the meter. New members (still inside their Bonus Rewards
-- period) never see it.
--
-- WHAT THIS FILE CHANGES IN YOUR DATA: it adds one column to rewards ("page_x", false for every existing reward) and creates new
-- tables. It does not change or delete any existing row. It also replaces nothing that exists: Page X has its own buy function.
-- Safe to run more than once.

alter table public.rewards add column if not exists page_x boolean not null default false;

-- One row of rules the owner can change.
create table if not exists public.page_x_settings (
  id boolean primary key default true check (id),
  enabled boolean not null default true,
  meter_target integer not null default 300 check (meter_target between 10 and 100000),
  return_hours integer not null default 36 check (return_hours between 1 and 240),
  timezone text not null default 'Africa/Lagos'
);
insert into public.page_x_settings (id) values (true) on conflict (id) do nothing;

-- What each kind of activity adds to the meter, and the most it can add in one day.
create table if not exists public.page_x_rules (
  kind text primary key check (kind in ('login', 'event', 'game', 'reward_view', 'reward_buy', 'time')),
  points integer not null check (points between 0 and 1000),
  daily_max integer not null check (daily_max between 0 and 10000)
);
insert into public.page_x_rules (kind, points, daily_max) values
  ('login', 10, 10), ('event', 3, 15), ('game', 4, 20), ('reward_view', 2, 10), ('reward_buy', 10, 10), ('time', 1, 6)
on conflict (kind) do nothing;

-- The meter itself.
create table if not exists public.page_x_meter (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  points integer not null default 0 check (points >= 0),
  last_shown_at timestamptz,
  last_reset_at timestamptz,
  updated_at timestamptz not null default now()
);

-- What was added today, so one kind of activity cannot fill the meter on its own.
create table if not exists public.page_x_activity (
  user_id uuid not null references public.profiles (id) on delete cascade,
  day date not null,
  kind text not null,
  points integer not null default 0,
  primary key (user_id, day, kind)
);

-- Analytics: icon shown, market opened, bought, admin test.
create table if not exists public.page_x_events (
  id bigint generated always as identity primary key,
  user_id uuid references public.profiles (id) on delete set null,
  kind text not null check (kind in ('shown', 'opened', 'bought')),
  reward_id uuid references public.rewards (id) on delete set null,
  points integer,
  created_at timestamptz not null default now()
);
create index if not exists page_x_events_created_idx on public.page_x_events (created_at desc);

alter table public.page_x_settings enable row level security;
alter table public.page_x_rules enable row level security;
alter table public.page_x_meter enable row level security;
alter table public.page_x_activity enable row level security;
alter table public.page_x_events enable row level security;
-- No policies: nobody reads or writes these tables directly. Everything goes through the functions below.
revoke all on public.page_x_settings, public.page_x_rules, public.page_x_meter, public.page_x_activity, public.page_x_events from anon, authenticated;

-- A new member is still inside the Bonus Rewards period.
create or replace function public.page_x_is_new(p_user uuid)
returns boolean
language sql stable security definer set search_path = public
as $$
  select coalesce(
    (select p.created_at > now() - make_interval(days => coalesce((select eligibility_days from public.bonus_settings limit 1), 7))
       from public.profiles p where p.id = p_user),
    true);
$$;
revoke all on function public.page_x_is_new(uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Filling the meter. The app calls this when something happens. The database decides: each kind has a daily maximum, a login
-- counts once a day, and the meter stops at its target. Calling it many times in a row adds nothing past the daily maximum.
-- ---------------------------------------------------------------------------
create or replace function public.page_x_track(p_kind text)
returns void
language plpgsql security definer set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  s public.page_x_settings%rowtype;
  r public.page_x_rules%rowtype;
  v_day date;
  v_today integer;
  v_add integer;
begin
  if v_user is null then return; end if;
  select * into s from public.page_x_settings limit 1;
  if not s.enabled then return; end if;
  select * into r from public.page_x_rules where kind = p_kind;
  if not found or r.points <= 0 then return; end if;
  if (select suspended from public.profiles where id = v_user) then return; end if;
  if public.page_x_is_new(v_user) then return; end if;

  v_day := (now() at time zone s.timezone)::date;
  insert into public.page_x_activity (user_id, day, kind, points) values (v_user, v_day, p_kind, 0) on conflict do nothing;
  select points into v_today from public.page_x_activity where user_id = v_user and day = v_day and kind = p_kind for update;
  v_add := least(r.points, r.daily_max - v_today);
  if v_add <= 0 then return; end if;
  -- A login is worth its points once a day, however the daily maximum is set.
  if p_kind = 'login' and v_today > 0 then return; end if;

  update public.page_x_activity set points = points + v_add where user_id = v_user and day = v_day and kind = p_kind;
  insert into public.page_x_meter (user_id, points) values (v_user, least(v_add, s.meter_target))
    on conflict (user_id) do update set points = least(s.meter_target, public.page_x_meter.points + v_add), updated_at = now();
end;
$$;
revoke all on function public.page_x_track(text) from public, anon;
grant execute on function public.page_x_track(text) to authenticated;

-- ---------------------------------------------------------------------------
-- Should the icon appear now? True at most once per "return" period: if the student misses it, it comes back later. Asking and
-- being shown happen together, so a refresh cannot make it appear twice.
-- ---------------------------------------------------------------------------
create or replace function public.page_x_appear()
returns boolean
language plpgsql security definer set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  s public.page_x_settings%rowtype;
  m public.page_x_meter%rowtype;
begin
  if v_user is null then return false; end if;
  select * into s from public.page_x_settings limit 1;
  if not s.enabled then return false; end if;
  if (select suspended from public.profiles where id = v_user) then return false; end if;
  if public.page_x_is_new(v_user) then return false; end if;
  select * into m from public.page_x_meter where user_id = v_user for update;
  if not found or m.points < s.meter_target then return false; end if;
  if m.last_shown_at is not null and m.last_shown_at > now() - make_interval(hours => s.return_hours) then return false; end if;
  update public.page_x_meter set last_shown_at = now() where user_id = v_user;
  insert into public.page_x_events (user_id, kind) values (v_user, 'shown');
  return true;
end;
$$;
revoke all on function public.page_x_appear() from public, anon;
grant execute on function public.page_x_appear() to authenticated;

-- The market: what the student can buy and at what price. Only works while their meter is full.
create or replace function public.page_x_market()
returns table (id uuid, name text, description text, image_path text, kind text, regular_price integer, price integer, stock integer)
language plpgsql security definer set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  s public.page_x_settings%rowtype;
begin
  if v_user is null then raise exception 'Sign in first'; end if;
  select * into s from public.page_x_settings limit 1;
  if not s.enabled or public.page_x_is_new(v_user)
     or coalesce((select m.points from public.page_x_meter m where m.user_id = v_user), 0) < s.meter_target then
    raise exception 'Page X is not open for you right now';
  end if;
  insert into public.page_x_events (user_id, kind) values (v_user, 'opened');
  return query
    select r.id, r.name, r.description, r.image_path, r.kind, r.cost_points, greatest(1, r.cost_points / 2), r.stock
    from public.rewards r
    where r.active and r.page_x and not r.is_bonus and (r.stock is null or r.stock > 0)
    order by random();
end;
$$;
revoke all on function public.page_x_market() from public, anon;
grant execute on function public.page_x_market() to authenticated;

-- ---------------------------------------------------------------------------
-- Buying through Page X. Half the regular price, rounded down. No stacking with any other discount. Needs a full meter and
-- resets it. Same checks as the regular store (suspension, WhatsApp number, delivery place, stock, per-person limit).
-- Returns {"kind":"item","id":...} or {"kind":"digital","title":...,"url":...}.
-- ---------------------------------------------------------------------------
create or replace function public.page_x_buy(p_reward uuid, p_location uuid default null)
returns jsonb
language plpgsql security definer set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  s public.page_x_settings%rowtype;
  v_reward public.rewards%rowtype;
  v_loc public.delivery_locations%rowtype;
  v_meter integer;
  v_balance integer;
  v_cost integer;
  v_used integer;
  v_url text;
  v_redemption uuid;
  v_old public.digital_purchases%rowtype;
begin
  if v_user is null then raise exception 'Sign in first'; end if;
  if (select suspended from public.profiles where id = v_user) then raise exception 'Your account is suspended'; end if;
  select * into s from public.page_x_settings limit 1;
  if not s.enabled or public.page_x_is_new(v_user) then raise exception 'Page X is not open for you right now'; end if;

  -- Lock the student first, so two taps at once cannot both spend the same meter or points.
  perform 1 from public.profiles where id = v_user for update;
  select points into v_meter from public.page_x_meter where user_id = v_user for update;
  if coalesce(v_meter, 0) < s.meter_target then raise exception 'Page X is not open for you right now'; end if;

  select * into v_reward from public.rewards where id = p_reward and active and page_x and not is_bonus for update;
  if not found then raise exception 'That reward is not in Page X'; end if;
  if v_reward.stock is not null and v_reward.stock <= 0 then raise exception 'That reward is sold out'; end if;
  v_cost := greatest(1, v_reward.cost_points / 2);

  if v_reward.per_user_limit is not null then
    select (select count(*) from public.redemptions where user_id = v_user and reward_id = v_reward.id)
         + (select count(*) from public.digital_purchases where user_id = v_user and reward_id = v_reward.id) into v_used;
    if v_used >= v_reward.per_user_limit then raise exception 'You have reached the limit for this reward'; end if;
  end if;

  select coalesce(sum(amount), 0) into v_balance from public.points_transactions where user_id = v_user;
  if v_balance < v_cost then raise exception 'Not enough Crumb Points'; end if;

  if v_reward.kind = 'digital' then
    -- Already owned: show it again, charge nothing, keep the meter.
    select * into v_old from public.digital_purchases where user_id = v_user and reward_id = v_reward.id;
    if found then return jsonb_build_object('kind', 'digital', 'title', v_old.title, 'url', v_old.url); end if;
    select f.url into v_url from public.reward_files f where f.reward_id = v_reward.id;
    if v_url is null then raise exception 'This item is not ready yet'; end if;
    insert into public.digital_purchases (user_id, reward_id, title, url, points_cost) values (v_user, v_reward.id, v_reward.name, v_url, v_cost);
    insert into public.points_transactions (user_id, amount, kind, note) values (v_user, -v_cost, 'redemption', 'Page X: ' || v_reward.name);
  else
    if coalesce((select phone from public.profiles where id = v_user), '') = '' then raise exception 'Add your WhatsApp number first'; end if;
    select * into v_loc from public.delivery_locations where id = p_location and active;
    if not found then raise exception 'Delivery is not available to that place'; end if;
    insert into public.redemptions (user_id, reward_id, points_cost, reward_name, delivery_location_id, delivery_location_name)
      values (v_user, v_reward.id, v_cost, v_reward.name, v_loc.id, v_loc.name) returning id into v_redemption;
    insert into public.points_transactions (user_id, amount, kind, note) values (v_user, -v_cost, 'redemption', 'Page X: ' || v_reward.name);
  end if;

  if v_reward.stock is not null then update public.rewards set stock = stock - 1 where id = v_reward.id; end if;
  update public.page_x_meter set points = 0, last_reset_at = now(), updated_at = now() where user_id = v_user;
  insert into public.page_x_events (user_id, kind, reward_id, points) values (v_user, 'bought', v_reward.id, v_cost);

  if v_reward.kind = 'digital' then return jsonb_build_object('kind', 'digital', 'title', v_reward.name, 'url', v_url); end if;
  return jsonb_build_object('kind', 'item', 'id', v_redemption);
end;
$$;
revoke all on function public.page_x_buy(uuid, uuid) from public, anon;
grant execute on function public.page_x_buy(uuid, uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Owner tools.
-- ---------------------------------------------------------------------------
create or replace function public.owner_get_page_x()
returns jsonb
language plpgsql stable security definer set search_path = public
as $$
begin
  if not public.is_owner() then raise exception 'Owner only'; end if;
  return jsonb_build_object(
    'settings', (select to_jsonb(s) from public.page_x_settings s limit 1),
    'rules', coalesce((select jsonb_agg(to_jsonb(r) order by r.kind) from public.page_x_rules r), '[]'::jsonb));
end;
$$;
revoke all on function public.owner_get_page_x() from public, anon;
grant execute on function public.owner_get_page_x() to authenticated;

create or replace function public.owner_set_page_x(p_enabled boolean, p_target integer, p_return_hours integer, p_rules jsonb)
returns void
language plpgsql security definer set search_path = public
as $$
declare
  v_rule jsonb;
begin
  if not public.is_owner() then raise exception 'Owner only'; end if;
  update public.page_x_settings set enabled = p_enabled, meter_target = p_target, return_hours = p_return_hours;
  for v_rule in select * from jsonb_array_elements(coalesce(p_rules, '[]'::jsonb)) loop
    update public.page_x_rules set points = (v_rule ->> 'points')::integer, daily_max = (v_rule ->> 'daily_max')::integer
      where kind = v_rule ->> 'kind';
  end loop;
  perform public.log_security_event('page_x_settings', 'info', auth.uid(), jsonb_build_object('enabled', p_enabled, 'target', p_target, 'return_hours', p_return_hours, 'rules', p_rules));
end;
$$;
revoke all on function public.owner_set_page_x(boolean, integer, integer, jsonb) from public, anon;
grant execute on function public.owner_set_page_x(boolean, integer, integer, jsonb) to authenticated;

-- Find one account by nickname and see its meter (for testing).
create or replace function public.owner_page_x_find(p_username text)
returns table (user_id uuid, username text, points integer, target integer, is_new boolean)
language plpgsql stable security definer set search_path = public
as $$
begin
  if not public.is_owner() then raise exception 'Owner only'; end if;
  return query
    select p.id, p.username, coalesce(m.points, 0), (select meter_target from public.page_x_settings limit 1), public.page_x_is_new(p.id)
    from public.profiles p left join public.page_x_meter m on m.user_id = p.id
    where lower(p.username) = lower(trim(p_username));
end;
$$;
revoke all on function public.owner_page_x_find(text) from public, anon;
grant execute on function public.owner_page_x_find(text) to authenticated;

-- Set a test account's meter. Gives no points. The icon's return timer is cleared so the icon can appear.
create or replace function public.owner_page_x_set_meter(p_user uuid, p_points integer)
returns void
language plpgsql security definer set search_path = public
as $$
declare
  v_target integer;
begin
  if not public.is_owner() then raise exception 'Owner only'; end if;
  select meter_target into v_target from public.page_x_settings limit 1;
  if p_points < 0 or p_points > v_target then raise exception 'Choose a number from 0 to %', v_target; end if;
  if not exists (select 1 from public.profiles where id = p_user) then raise exception 'No such account'; end if;
  insert into public.page_x_meter (user_id, points, last_shown_at) values (p_user, p_points, null)
    on conflict (user_id) do update set points = p_points, last_shown_at = null, updated_at = now();
  perform public.log_security_event('page_x_meter_set', 'info', p_user, jsonb_build_object('points', p_points, 'by', auth.uid()));
end;
$$;
revoke all on function public.owner_page_x_set_meter(uuid, integer) from public, anon;
grant execute on function public.owner_page_x_set_meter(uuid, integer) to authenticated;

-- A look at the market for the owner's test button. Changes nothing and buying is not possible through it.
create or replace function public.owner_page_x_preview()
returns table (id uuid, name text, description text, image_path text, kind text, regular_price integer, price integer, stock integer)
language plpgsql stable security definer set search_path = public
as $$
begin
  if not public.is_owner() then raise exception 'Owner only'; end if;
  return query
    select r.id, r.name, r.description, r.image_path, r.kind, r.cost_points, greatest(1, r.cost_points / 2), r.stock
    from public.rewards r where r.active and r.page_x and not r.is_bonus order by r.name;
end;
$$;
revoke all on function public.owner_page_x_preview() from public, anon;
grant execute on function public.owner_page_x_preview() to authenticated;

-- Analytics for the last p_days days.
create or replace function public.owner_page_x_analytics(p_days integer default 30)
returns jsonb
language plpgsql stable security definer set search_path = public
as $$
declare
  v_since timestamptz := now() - make_interval(days => greatest(1, least(coalesce(p_days, 30), 365)));
  v_target integer;
begin
  if not public.is_owner() then raise exception 'Owner only'; end if;
  select meter_target into v_target from public.page_x_settings limit 1;
  return jsonb_build_object(
    'meters_started', (select count(*) from public.page_x_meter where points > 0),
    'meters_full', (select count(*) from public.page_x_meter where points >= v_target),
    'shown', (select count(*) from public.page_x_events where kind = 'shown' and created_at >= v_since),
    'opened', (select count(*) from public.page_x_events where kind = 'opened' and created_at >= v_since),
    'bought', (select count(*) from public.page_x_events where kind = 'bought' and created_at >= v_since),
    'points_spent', (select coalesce(sum(points), 0) from public.page_x_events where kind = 'bought' and created_at >= v_since),
    'top_rewards', coalesce((
      select jsonb_agg(jsonb_build_object('name', t.name, 'count', t.n) order by t.n desc)
      from (select coalesce(r.name, 'Removed reward') as name, count(*) as n
            from public.page_x_events e left join public.rewards r on r.id = e.reward_id
            where e.kind = 'bought' and e.created_at >= v_since group by 1 order by n desc limit 10) t), '[]'::jsonb),
    'offered', (select count(*) from public.rewards where active and page_x and not is_bonus));
end;
$$;
revoke all on function public.owner_page_x_analytics(integer) from public, anon;
grant execute on function public.owner_page_x_analytics(integer) to authenticated;
