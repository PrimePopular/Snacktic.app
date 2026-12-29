-- 108: more badges people earn. Run after 107. Safe to run twice.
--  streak-100 : 100 days in a row, each with at least 5 minutes in Snacktic. The team is told so a free item can be given.
--  squad / squad-100 / squad-1000 : 4, 100 and 1000 friends who joined through your invite.
--  gamer      : 30 games played.
-- Nobody is ever shown how a badge is earned.

alter table public.earned_badges drop constraint if exists earned_badges_slug_check;
alter table public.earned_badges add constraint earned_badges_slug_check check (slug in
  ('night-crawler', 'amebo', 'event-creator', 'detective', 'streak-100', 'squad', 'squad-100', 'squad-1000', 'gamer'));

-- Seconds spent in the app each day (Nigerian time). Only the person's own row grows, and only by small steps.
create table if not exists public.daily_usage (
  user_id uuid not null references public.profiles (id) on delete cascade,
  day date not null,
  seconds integer not null default 0,
  primary key (user_id, day)
);
alter table public.daily_usage enable row level security;
revoke all on public.daily_usage from anon, authenticated;

create or replace function public.record_usage(p_seconds integer) returns void
language plpgsql security definer set search_path = public
as $$
declare uid uuid := auth.uid(); d date := (now() at time zone 'Africa/Lagos')::date; s integer := least(greatest(coalesce(p_seconds, 0), 0), 90);
begin
  if uid is null or s = 0 then return; end if;
  insert into public.daily_usage (user_id, day, seconds) values (uid, d, s)
    on conflict (user_id, day) do update set seconds = least(public.daily_usage.seconds + s, 86400);
  delete from public.daily_usage where user_id = uid and day < d - 400;
end $$;

-- Checks every earned-by-doing badge for this person. Returns the slugs earned just now.
create or replace function public.earn_checks() returns text[]
language plpgsql security definer set search_path = public
as $$
declare
  uid uuid := auth.uid(); got text[] := '{}'; inv integer; plays integer; run integer := 0; d date := (now() at time zone 'Africa/Lagos')::date; ok boolean;
begin
  if uid is null then return got; end if;
  if exists (select 1 from public.profiles where id = uid and role in ('owner')) then return got; end if;

  select count(*) into inv from public.invites where referrer_id = uid;
  if inv >= 4 and public.earn_badge(uid, 'squad') then got := array_append(got, 'squad'::text); end if;
  if inv >= 100 and public.earn_badge(uid, 'squad-100') then got := array_append(got, 'squad-100'::text); end if;
  if inv >= 1000 and public.earn_badge(uid, 'squad-1000') then got := array_append(got, 'squad-1000'::text); end if;

  select count(*) into plays from public.game_plays where user_id = uid;
  if plays >= 30 and public.earn_badge(uid, 'gamer') then got := array_append(got, 'gamer'::text); end if;

  if not exists (select 1 from public.earned_badges where user_id = uid and slug = 'streak-100') then
    -- count back from today (or yesterday, if today is not finished yet) while each day has 5 minutes
    ok := exists (select 1 from public.daily_usage where user_id = uid and day = d and seconds >= 300);
    if not ok then d := d - 1; end if;
    loop
      exit when not exists (select 1 from public.daily_usage where user_id = uid and day = d and seconds >= 300);
      run := run + 1; d := d - 1; exit when run >= 100;
    end loop;
    if run >= 100 and public.earn_badge(uid, 'streak-100') then got := array_append(got, 'streak-100'::text); end if;
  end if;
  return got;
end $$;

-- Team only: who earned the 100 day badge, so a free item can be handed over.
create or replace function public.team_streak_winners() returns jsonb
language plpgsql stable security definer set search_path = public
as $$
begin
  if not coalesce(public.is_admin(), false) then raise exception 'Admins only'; end if;
  return (select coalesce(jsonb_agg(jsonb_build_object('userId', e.user_id, 'username', p.username, 'at', e.earned_at) order by e.earned_at desc), '[]'::jsonb)
          from public.earned_badges e join public.profiles p on p.id = e.user_id where e.slug = 'streak-100');
end $$;

revoke all on function public.record_usage(integer), public.earn_checks(), public.team_streak_winners() from public, anon;
grant execute on function public.record_usage(integer), public.earn_checks(), public.team_streak_winners() to authenticated;
notify pgrst, 'reload schema';
