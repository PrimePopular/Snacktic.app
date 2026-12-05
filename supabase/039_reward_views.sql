-- Update 036: tap-to-expand rewards record when a signed-in student opens a reward and how long they looked at it.
-- Run once in the Supabase SQL Editor, after 038. Safe to run again.
-- This is only for the owner's insight (which rewards people look at, and for how long). It never gives or takes points.
-- Old records are removed automatically after 60 days, so the free database stays small.

create table if not exists public.reward_views (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  reward_id uuid references public.rewards (id) on delete set null,
  opened_at timestamptz not null default now(),
  seconds integer not null default 0 check (seconds between 0 and 600),
  closed boolean not null default false
);
create index if not exists reward_views_reward_idx on public.reward_views (reward_id, opened_at desc);
create index if not exists reward_views_user_idx on public.reward_views (user_id, opened_at desc);
alter table public.reward_views enable row level security;   -- no policies: written only by the functions below, read only by the owner's report

-- A student opened a reward's details. Returns the id of this view, or null if nothing was recorded (not signed in, unknown
-- reward, or too many opens in a minute). Failing quietly is on purpose: tracking must never get in the way of browsing.
create or replace function public.begin_reward_view(p_reward uuid)
returns uuid
language plpgsql security definer set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  v_id uuid;
begin
  if v_user is null or p_reward is null then return null; end if;
  if not exists (select 1 from public.rewards where id = p_reward) then return null; end if;
  if (select count(*) from public.reward_views where user_id = v_user and opened_at > now() - interval '1 minute') >= 40 then return null; end if;
  insert into public.reward_views (user_id, reward_id) values (v_user, p_reward) returning id into v_id;
  return v_id;
end;
$$;
revoke all on function public.begin_reward_view(uuid) from public, anon;
grant execute on function public.begin_reward_view(uuid) to authenticated;

-- The student closed the details (or left the app). Saves how many seconds they looked. Only the person who opened it can close it,
-- only once, and the time can never be longer than the real time since it was opened (plus a couple of seconds).
create or replace function public.end_reward_view(p_view uuid, p_seconds integer)
returns void
language plpgsql security definer set search_path = public
as $$
begin
  if auth.uid() is null or p_view is null then return; end if;
  update public.reward_views
    set seconds = least(greatest(coalesce(p_seconds, 0), 0), 600, extract(epoch from (now() - opened_at))::integer + 2),
        closed = true
    where id = p_view and user_id = auth.uid() and closed = false;
end;
$$;
revoke all on function public.end_reward_view(uuid, integer) from public, anon;
grant execute on function public.end_reward_view(uuid, integer) to authenticated;

-- Owner only: for each reward, how many times it was opened, by how many students, and the average time looked at.
create or replace function public.owner_reward_view_stats(p_days integer default 30)
returns table (reward_name text, kind text, opens bigint, viewers bigint, avg_seconds numeric, last_opened timestamptz)
language plpgsql security definer set search_path = public
as $$
begin
  if not public.is_owner() then raise exception 'Owner only'; end if;
  return query
    select r.name, r.kind, count(*), count(distinct v.user_id),
           round(coalesce(avg(v.seconds) filter (where v.closed), 0), 1),
           max(v.opened_at)
    from public.reward_views v
    join public.rewards r on r.id = v.reward_id
    where v.opened_at > now() - make_interval(days => greatest(least(coalesce(p_days, 30), 365), 1))
    group by r.id, r.name, r.kind
    order by count(*) desc, r.name;
end;
$$;
revoke all on function public.owner_reward_view_stats(integer) from public, anon;
grant execute on function public.owner_reward_view_stats(integer) to authenticated;

-- Nightly cleanup also forgets reward views older than 60 days (everything else is exactly as before).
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

  return jsonb_build_object('orders', v_orders, 'notifications', v_notes, 'game_plays', v_plays, 'game_attempts', v_attempts);
end;
$$;
revoke all on function public.run_cleanup() from public, anon, authenticated;
