-- 092: the Detective badge. Run after 091. Safe to run twice.
-- Open every page of Snacktic (each for a couple of seconds) and you earn it. It shows the names of all badges (never how to earn them).
-- When a new page is added, everyone loses the badge and must find the new page to get it back.

alter table public.earned_badges drop constraint if exists earned_badges_slug_check;
alter table public.earned_badges add constraint earned_badges_slug_check check (slug in ('night-crawler', 'amebo', 'event-creator', 'detective'));

create table if not exists public.detective_pages (slug text primary key, label text not null, active boolean not null default true, added_at timestamptz not null default now());
alter table public.detective_pages enable row level security;
revoke all on public.detective_pages from anon, authenticated;
create table if not exists public.detective_visits (user_id uuid not null references public.profiles (id) on delete cascade, slug text not null, primary key (user_id, slug));
alter table public.detective_visits enable row level security;
revoke all on public.detective_visits from anon, authenticated;
create table if not exists public.detective_notice (user_id uuid primary key references public.profiles (id) on delete cascade);
alter table public.detective_notice enable row level security;
revoke all on public.detective_notice from anon, authenticated;

insert into public.detective_pages (slug, label) values
 ('home', 'Home'), ('discover', 'Discover: Events'), ('discover-places', 'Discover: Places'), ('discover-shops', 'Discover: Shops'),
 ('discover-announcements', 'Discover: Announcements'), ('discover-news', 'Discover: News'), ('feed', 'Feed'), ('games', 'Games'),
 ('gallery', 'Game gallery'), ('duo', 'Play Together'), ('find-a-friend', 'Find a Friend'), ('support', 'Support'), ('fp-store', 'Friend Points store'),
 ('rewards', 'Rewards'), ('profile', 'Profile: About'), ('profile-posts', 'Profile: Posts'), ('profile-games', 'Profile: Games'),
 ('profile-badges', 'Profile: Badges'), ('profile-settings', 'Profile: Settings'), ('terms', 'Terms'), ('privacy', 'Privacy'), ('fair-play', 'Fair play'),
 ('anonymous', 'Anonymous nights'), ('page-x', 'Page X'), ('saved', 'Saved events'), ('my-events', 'Add your event'), ('about', 'About Snacktic')
on conflict (slug) do nothing;

-- Called after a page has been open for a couple of seconds. True = the Detective badge was just earned.
create or replace function public.detective_visit(p_slug text) returns boolean
language plpgsql security definer set search_path = public
as $$
declare uid uuid := auth.uid();
begin
  if uid is null then return false; end if;
  if not exists (select 1 from public.detective_pages where slug = p_slug and active) then return false; end if;
  insert into public.detective_visits (user_id, slug) values (uid, p_slug) on conflict do nothing;
  if exists (select 1 from public.earned_badges where user_id = uid and slug = 'detective') then return false; end if;
  if exists (select 1 from public.detective_pages p where p.active and not exists (select 1 from public.detective_visits v where v.user_id = uid and v.slug = p.slug)) then return false; end if;
  delete from public.detective_notice where user_id = uid;
  return public.earn_badge(uid, 'detective');
end $$;

-- For the app: pages found so far, how many there are, whether the badge is held, and whether a new page just appeared (shown once).
create or replace function public.detective_status() returns jsonb
language plpgsql security definer set search_path = public
as $$
declare uid uuid := auth.uid(); found integer; total integer; held boolean; fresh boolean;
begin
  if uid is null then return null; end if;
  select count(*) into total from public.detective_pages where active;
  select count(*) into found from public.detective_visits v join public.detective_pages p on p.slug = v.slug and p.active where v.user_id = uid;
  held := exists (select 1 from public.earned_badges where user_id = uid and slug = 'detective');
  fresh := exists (select 1 from public.detective_notice where user_id = uid);
  if fresh then delete from public.detective_notice where user_id = uid; end if;
  return jsonb_build_object('found', found, 'total', total, 'held', held, 'newPage', fresh, 'slugs', (select coalesce(jsonb_agg(slug), '[]'::jsonb) from public.detective_visits where user_id = uid));
end $$;

-- Detectives see every badge name (never how to earn it). Gallery game badges and Admin / Helper badges are left out.
create or replace function public.detective_badge_list() returns jsonb
language plpgsql stable security definer set search_path = public
as $$
declare uid uuid := auth.uid();
begin
  if uid is null or not exists (select 1 from public.earned_badges where user_id = uid and slug = 'detective') then return '[]'::jsonb; end if;
  return (select coalesce(jsonb_agg(x.j), '[]'::jsonb) from (
    select jsonb_build_object('kind', 'special', 'ref', t.slug, 'name', t.name, 'emoji', t.emoji, 'color', t.color,
             'have', exists (select 1 from public.member_badges m where m.type_id = t.id and m.user_id = uid and m.status = 'active')) as j
      from public.badge_types t where t.active and t.grants_role is null
    ) x);
end $$;

-- Owner: add a page to the hunt. Everyone loses the Detective badge until they find it.
create or replace function public.owner_add_detective_page(p_slug text, p_label text) returns void
language plpgsql security definer set search_path = public
as $$
begin
  if not coalesce(public.is_owner(), false) then raise exception 'Owner only'; end if;
  insert into public.detective_pages (slug, label) values (btrim(p_slug), btrim(p_label)) on conflict (slug) do update set active = true, label = excluded.label;
  insert into public.detective_notice (user_id) select user_id from public.earned_badges where slug = 'detective' on conflict do nothing;
  delete from public.earned_badges where slug = 'detective';
end $$;

revoke all on function public.detective_visit(text), public.detective_status(), public.detective_badge_list(), public.owner_add_detective_page(text, text) from public, anon;
grant execute on function public.detective_visit(text), public.detective_status(), public.detective_badge_list(), public.owner_add_detective_page(text, text) to authenticated;
notify pgrst, 'reload schema';
