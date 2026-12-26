-- 090: badges people earn by doing things (not handed out by the owner).
--   night-crawler : open Snacktic between 9pm and midnight (Nigerian time). Unlocks dark mode.
--   amebo         : read every post of an Anonymous night.
--   event-creator : 100 of your events approved.
-- Each person can hide any badge from their profile. Run after 089. Safe to run twice.

create table if not exists public.earned_badges (
  user_id uuid not null references public.profiles (id) on delete cascade,
  slug text not null check (slug in ('night-crawler', 'amebo', 'event-creator')),
  earned_at timestamptz not null default now(),
  hidden boolean not null default false,
  primary key (user_id, slug)
);
alter table public.earned_badges enable row level security;
revoke all on public.earned_badges from anon, authenticated;

-- Internal: give a badge once. Returns true only the first time.
create or replace function public.earn_badge(p_user uuid, p_slug text) returns boolean
language plpgsql security definer set search_path = public
as $$
declare n integer;
begin
  insert into public.earned_badges (user_id, slug) values (p_user, p_slug) on conflict do nothing;
  get diagnostics n = row_count;
  return n > 0;
end $$;
revoke all on function public.earn_badge(uuid, text) from public, anon, authenticated;

-- Called when the app opens. True = just earned (show the full-screen moment).
create or replace function public.earn_night_crawler() returns boolean
language plpgsql security definer set search_path = public
as $$
declare uid uuid := auth.uid(); h integer;
begin
  if uid is null then return false; end if;
  h := extract(hour from (now() at time zone 'Africa/Lagos'))::integer;
  if h < 21 then return false; end if;
  return public.earn_badge(uid, 'night-crawler');
end $$;

-- Called when someone has scrolled past every post of the night (at least 5 posts, and the night must be open now).
create or replace function public.earn_amebo() returns boolean
language plpgsql security definer set search_path = public
as $$
declare uid uuid := auth.uid();
begin
  if uid is null then return false; end if;
  if not coalesce(public.anon_is_open(), false) then return false; end if;
  return public.earn_badge(uid, 'amebo');
end $$;

-- Called when My events opens: 100 approved events earn the Event Creator badge.
create or replace function public.earn_event_creator() returns boolean
language plpgsql security definer set search_path = public
as $$
declare uid uuid := auth.uid();
begin
  if uid is null then return false; end if;
  if (select count(*) from public.event_submissions where user_id = uid and status = 'approved') < 100 then return false; end if;
  return public.earn_badge(uid, 'event-creator');
end $$;

create or replace function public.my_earned_badges() returns jsonb
language sql stable security definer set search_path = public
as $$
  select coalesce(jsonb_agg(jsonb_build_object('slug', slug, 'earnedAt', earned_at, 'hidden', hidden) order by earned_at), '[]'::jsonb)
  from public.earned_badges where user_id = auth.uid();
$$;

create or replace function public.set_earned_badge_hidden(p_slug text, p_hidden boolean) returns void
language plpgsql security definer set search_path = public
as $$
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  update public.earned_badges set hidden = p_hidden where user_id = auth.uid() and slug = p_slug;
end $$;

-- What anyone can see on a profile: only badges the person has not hidden. The owner shows none.
create or replace function public.earned_badges_of(p_user uuid) returns text[]
language sql stable security definer set search_path = public
as $$
  select coalesce(array_agg(b.slug order by b.earned_at), '{}') from public.earned_badges b
  where b.user_id = p_user and not b.hidden
    and not exists (select 1 from public.profiles o where o.id = p_user and o.role = 'owner');
$$;

revoke all on function public.earn_night_crawler(), public.earn_amebo(), public.earn_event_creator(), public.my_earned_badges(), public.set_earned_badge_hidden(text, boolean) from public, anon;
grant execute on function public.earn_night_crawler(), public.earn_amebo(), public.earn_event_creator(), public.my_earned_badges(), public.set_earned_badge_hidden(text, boolean) to authenticated;
grant execute on function public.earned_badges_of(uuid) to anon, authenticated;
notify pgrst, 'reload schema';
