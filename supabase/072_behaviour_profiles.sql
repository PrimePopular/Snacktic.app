-- 072: behaviour profiles.
-- Each phone sends ONE small summary per finished day (counts only: seconds per section, how many things of each kind were
-- opened, games played, interest tags, notification taps). Never typed text, messages or anything personal.
-- The server keeps a short profile per person (used later to personalise the feed, rewards and ads) and the owner can read a
-- group report: totals and "how many people did this", never names. Profiles are deleted with the account.
-- Run once in the Supabase SQL editor.

create table if not exists public.behaviour_days (
  user_id uuid not null references public.profiles(id) on delete cascade,
  day date not null,
  summary jsonb not null,
  primary key (user_id, day)
);
create table if not exists public.behaviour_profiles (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  audience text not null default 'student',
  sections jsonb not null default '{}'::jsonb,
  opened jsonb not null default '{}'::jsonb,
  games jsonb not null default '{}'::jsonb,
  interests jsonb not null default '{}'::jsonb,
  notif_taps integer not null default 0,
  days_active integer not null default 0,
  first_day date,
  last_day date,
  updated_at timestamptz not null default now()
);
alter table public.behaviour_days enable row level security;
alter table public.behaviour_profiles enable row level security;
-- No policies on purpose: everything goes through the functions below.

-- Keep only short keys with plain numbers, at most 40 of them.
create or replace function public.behaviour_clean(j jsonb) returns jsonb
language sql immutable as $$
  select coalesce(jsonb_object_agg(k, v), '{}'::jsonb) from (
    select left(key, 40) as k, least(greatest(value::numeric, 0), 100000) as v
    from jsonb_each(case when jsonb_typeof(j) = 'object' then j else '{}'::jsonb end)
    where jsonb_typeof(value) = 'number'
    limit 40
  ) x
$$;

create or replace function public.behaviour_merge(a jsonb, b jsonb) returns jsonb
language sql immutable as $$
  select coalesce(jsonb_object_agg(k, v), '{}'::jsonb) from (
    select k, sum(v) as v from (
      select key as k, value::numeric as v from jsonb_each_text(coalesce(a, '{}'::jsonb))
      union all
      select key, value::numeric from jsonb_each_text(coalesce(b, '{}'::jsonb))
    ) u group by k order by sum(v) desc limit 60
  ) y
$$;

-- One finished day from one phone. Counted once per day (a repeat is ignored), and never for hidden accounts (the owner).
create or replace function public.submit_behaviour(p_day date, p_summary jsonb) returns boolean
language plpgsql security definer set search_path = public as $$
declare
  v_user uuid := auth.uid();
  v_sections jsonb; v_opened jsonb; v_games jsonb; v_interests jsonb; v_taps integer; v_role text; v_hidden boolean;
begin
  if v_user is null or p_day is null or p_summary is null then return false; end if;
  if p_day > current_date or p_day < current_date - 8 then return false; end if;
  if length(p_summary::text) > 4000 then return false; end if;
  select role, coalesce(hidden, false) into v_role, v_hidden from public.profiles where id = v_user;
  if not found or v_hidden then return false; end if;
  if exists (select 1 from public.behaviour_days where user_id = v_user and day = p_day) then return false; end if;

  v_sections := public.behaviour_clean(p_summary -> 'sections');
  v_opened := public.behaviour_clean(p_summary -> 'opened');
  v_games := public.behaviour_clean(p_summary -> 'games');
  v_interests := public.behaviour_clean(p_summary -> 'interests');
  v_taps := least(greatest(coalesce((p_summary ->> 'notifTaps')::integer, 0), 0), 1000);

  insert into public.behaviour_days (user_id, day, summary)
  values (v_user, p_day, jsonb_build_object('sections', v_sections, 'opened', v_opened, 'games', v_games, 'interests', v_interests, 'notifTaps', v_taps));

  insert into public.behaviour_profiles (user_id, audience, sections, opened, games, interests, notif_taps, days_active, first_day, last_day)
  values (v_user, case when v_role = 'vendor' then 'vendor' else 'student' end, v_sections, v_opened, v_games, v_interests, v_taps, 1, p_day, p_day)
  on conflict (user_id) do update set
    audience = excluded.audience,
    sections = public.behaviour_merge(behaviour_profiles.sections, excluded.sections),
    opened = public.behaviour_merge(behaviour_profiles.opened, excluded.opened),
    games = public.behaviour_merge(behaviour_profiles.games, excluded.games),
    interests = public.behaviour_merge(behaviour_profiles.interests, excluded.interests),
    notif_taps = behaviour_profiles.notif_taps + excluded.notif_taps,
    days_active = behaviour_profiles.days_active + 1,
    first_day = least(behaviour_profiles.first_day, excluded.first_day),
    last_day = greatest(behaviour_profiles.last_day, excluded.last_day),
    updated_at = now();

  delete from public.behaviour_days where day < current_date - 120;
  return true;
end $$;

-- Group report for the owner only. Counts of people, never names.
create or replace function public.owner_behaviour_report(p_from date, p_to date) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v jsonb;
begin
  if not coalesce(public.is_owner(), false) then raise exception 'Only the owner can see this report'; end if;
  with d as (
    select b.user_id, b.day, b.summary, coalesce(p.role, 'student') as role
    from public.behaviour_days b join public.profiles p on p.id = b.user_id
    where b.day between p_from and p_to
  ),
  per_user as (
    select user_id, count(*) as days,
           sum((select coalesce(sum(value::numeric), 0) from jsonb_each_text(summary -> 'sections'))) as secs,
           sum((summary ->> 'notifTaps')::int) as taps
    from d group by user_id
  ),
  avg_secs as (select coalesce(avg(secs), 0) as a from per_user),
  sec as (
    select key as name, sum(value::numeric) as seconds, count(distinct user_id) as people
    from d, jsonb_each_text(d.summary -> 'sections') group by key order by seconds desc limit 20
  ),
  opn as (
    select key as name, sum(value::numeric) as total, count(distinct user_id) as people
    from d, jsonb_each_text(d.summary -> 'opened') group by key order by total desc
  ),
  gms as (
    select key as name, sum(value::numeric) as plays, count(distinct user_id) as people
    from d, jsonb_each_text(d.summary -> 'games') group by key order by plays desc limit 20
  ),
  intr as (
    select key as name, sum(value::numeric) as total, count(distinct user_id) as people
    from d, jsonb_each_text(d.summary -> 'interests') group by key order by total desc limit 15
  ),
  daily as (select day, count(distinct user_id) as people from d group by day order by day)
  select jsonb_build_object(
    'from', p_from, 'to', p_to,
    'activePeople', (select count(*) from per_user),
    'students', (select count(distinct user_id) from d where role <> 'vendor'),
    'vendors', (select count(distinct user_id) from d where role = 'vendor'),
    'returning5', (select count(*) from per_user where days >= 5),
    'outliers', (select count(*) from per_user, avg_secs where secs > 2 * a and a > 0),
    'notifPeople', (select count(*) from per_user where taps > 0),
    'notifTaps', (select coalesce(sum(taps), 0) from per_user),
    'sections', coalesce((select jsonb_agg(to_jsonb(sec)) from sec), '[]'::jsonb),
    'opened', coalesce((select jsonb_agg(to_jsonb(opn)) from opn), '[]'::jsonb),
    'games', coalesce((select jsonb_agg(to_jsonb(gms)) from gms), '[]'::jsonb),
    'interests', coalesce((select jsonb_agg(to_jsonb(intr)) from intr), '[]'::jsonb),
    'daily', coalesce((select jsonb_agg(to_jsonb(daily)) from daily), '[]'::jsonb)
  ) into v;
  return v;
end $$;

-- What the app can use to personalise one person's feed: their top sections and interests.
create or replace function public.my_behaviour_profile() returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce((select jsonb_build_object('sections', sections, 'opened', opened, 'games', games, 'interests', interests, 'daysActive', days_active)
                   from public.behaviour_profiles where user_id = auth.uid()), '{}'::jsonb)
$$;

-- The average profile (for someone new): the most used sections and interests across everyone, top five of each.
create or replace function public.behaviour_average() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'sections', coalesce((select jsonb_agg(name) from (select key as name from public.behaviour_profiles, jsonb_each_text(sections) group by key order by sum(value::numeric) desc limit 5) a), '[]'::jsonb),
    'interests', coalesce((select jsonb_agg(name) from (select key as name from public.behaviour_profiles, jsonb_each_text(interests) group by key order by sum(value::numeric) desc limit 5) b), '[]'::jsonb)
  )
$$;

-- Let someone wipe their own profile at any time.
create or replace function public.delete_my_behaviour() returns void
language sql security definer set search_path = public as $$
  delete from public.behaviour_days where user_id = auth.uid();
  delete from public.behaviour_profiles where user_id = auth.uid();
$$;

grant execute on function public.submit_behaviour(date, jsonb) to authenticated;
grant execute on function public.owner_behaviour_report(date, date) to authenticated;
grant execute on function public.my_behaviour_profile() to authenticated;
grant execute on function public.behaviour_average() to authenticated;
grant execute on function public.delete_my_behaviour() to authenticated;
notify pgrst, 'reload schema';
