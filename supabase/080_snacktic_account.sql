-- 080: the Snacktic account in Spread, and one give per person per post.
-- Run after 078 (and 079). Safe to run twice.
--  * Snacktic is not a real person. The owner, and any admin the owner picks, can post as it.
--  * Nobody's email or id is shown on those posts.
--  * Everyone (admins too) can give points to a post once. Tapping again within 3 minutes takes it back.

create table if not exists public.snacktic_posters (user_id uuid primary key references public.profiles(id) on delete cascade, added_at timestamptz not null default now());
alter table public.snacktic_posters enable row level security;
drop policy if exists "no direct snacktic_posters" on public.snacktic_posters;
create policy "no direct snacktic_posters" on public.snacktic_posters for select using (false);

alter table public.feed_posts add column if not exists as_snacktic boolean not null default false;
alter table public.feed_settings add column if not exists snacktic_bio text not null default 'The official account of Snacktic. News, events and what is new on campus.';
alter table public.feed_settings add column if not exists snacktic_banner text not null default 'sunrise';

create or replace function public.feed_can_post_as_snacktic() returns boolean
language sql stable security definer set search_path = public
as $$ select coalesce(public.is_owner(), false) or exists (select 1 from public.snacktic_posters where user_id = auth.uid()) $$;

-- Owner: who may post as Snacktic. Returns admins and people already on the list; the owner never appears.
create or replace function public.owner_snacktic_posters() returns table (user_id uuid, username text, allowed boolean)
language plpgsql security definer set search_path = public
as $$
begin
  if not coalesce(public.is_owner(), false) then raise exception 'Owner only'; end if;
  return query
    select p.id, coalesce(nullif(p.username, ''), 'Admin'), exists (select 1 from public.snacktic_posters s where s.user_id = p.id)
      from public.profiles p
     where p.role = 'admin' or exists (select 1 from public.snacktic_posters s where s.user_id = p.id)
     order by 2;
end;
$$;
create or replace function public.owner_set_snacktic_poster(p_user uuid, p_on boolean) returns void
language plpgsql security definer set search_path = public
as $$
begin
  if not coalesce(public.is_owner(), false) then raise exception 'Owner only'; end if;
  if p_on then insert into public.snacktic_posters (user_id) values (p_user) on conflict do nothing;
  else delete from public.snacktic_posters where user_id = p_user; end if;
end;
$$;
create or replace function public.owner_set_snacktic_profile(p_bio text, p_banner text) returns void
language plpgsql security definer set search_path = public
as $$
begin
  if not coalesce(public.is_owner(), false) then raise exception 'Owner only'; end if;
  update public.feed_settings set snacktic_bio = left(coalesce(p_bio, ''), 200), snacktic_banner = left(coalesce(nullif(p_banner, ''), 'sunrise'), 20) where id = 1;
end;
$$;
create or replace function public.feed_snacktic_profile() returns table (bio text, banner text, can_post boolean)
language sql stable security definer set search_path = public
as $$ select s.snacktic_bio, s.snacktic_banner, public.feed_can_post_as_snacktic() from public.feed_settings s where s.id = 1 $$;

drop function if exists public.feed_create_post(text, text[]);
create or replace function public.feed_create_post(p_body text, p_images text[] default '{}', p_as_snacktic boolean default false) returns uuid
language plpgsql security definer set search_path = public
as $$
declare uid uuid := auth.uid(); new_id uuid; sus boolean;
begin
  if uid is null then raise exception 'Sign in first'; end if;
  select coalesce(suspended, false) into sus from public.profiles where id = uid;
  if sus then raise exception 'Your account is suspended'; end if;
  if coalesce(p_as_snacktic, false) and not public.feed_can_post_as_snacktic() then raise exception 'You cannot post as Snacktic'; end if;
  if not coalesce(p_as_snacktic, false) and (select count(*) from public.feed_posts where author_id = uid and not as_snacktic and created_at > now() - interval '1 day') >= 20 then
    raise exception 'That is plenty for today. Come back tomorrow.';
  end if;
  if exists (select 1 from unnest(coalesce(p_images, '{}')) i where split_part(i, '/', 1) <> uid::text) then raise exception 'Pictures must be your own'; end if;
  if char_length(btrim(coalesce(p_body, ''))) = 0 and coalesce(array_length(p_images, 1), 0) = 0 then raise exception 'Write something or add a picture first'; end if;
  insert into public.feed_posts (author_id, body, images, as_snacktic) values (uid, btrim(coalesce(p_body, '')), coalesce(p_images, '{}'), coalesce(p_as_snacktic, false)) returning id into new_id;
  return new_id;
end;
$$;

-- One give per person per post, for everyone including admins.
create or replace function public.feed_contribute(p_post uuid, p_amount integer default null) returns integer
language plpgsql security definer set search_path = public
as $$
declare uid uuid := auth.uid(); amt integer; cap integer; bal integer; author uuid; total integer;
begin
  if uid is null then raise exception 'Sign in first'; end if;
  if coalesce((select suspended from public.profiles where id = uid), false) then raise exception 'Your account is suspended'; end if;
  perform pg_advisory_xact_lock(hashtext(uid::text));
  select author_id into author from public.feed_posts where id = p_post and deleted_at is null and expires_at > now() and settled_at is null;
  if author is null then raise exception 'That post is not available'; end if;
  if author = uid then raise exception 'You cannot give points to your own post'; end if;
  if exists (select 1 from public.feed_contributions where post_id = p_post and giver_id = uid and undone_at is null) then
    raise exception 'You already gave to this post';
  end if;
  amt := coalesce(p_amount, public.feed_my_tap());
  select max_tap into cap from public.feed_settings where id = 1;
  if amt < 1 then raise exception 'Give at least 1 point'; end if;
  if not public.feed_is_team() and amt > coalesce(cap, 10) then raise exception 'The most you can give is % points at a time', cap; end if;
  select coalesce(sum(amount), 0) into bal from public.points_transactions where user_id = uid;
  if bal < amt then raise exception 'You need % points for this. You have %.', amt, bal; end if;
  insert into public.feed_contributions (post_id, giver_id, amount) values (p_post, uid, amt);
  insert into public.points_transactions (user_id, amount, kind, note) values (uid, -amt, 'spread_give', 'Appreciated a post');
  select coalesce(sum(amount), 0) into total from public.feed_contributions where post_id = p_post and undone_at is null;
  return total;
end;
$$;

-- Feed: official posts show as Snacktic, with no author id. p_official = true lists only Snacktic's posts (its profile page).
drop function if exists public.feed_list(integer, timestamptz);
create or replace function public.feed_list(p_limit integer default 20, p_before timestamptz default null, p_official boolean default false)
returns table (id uuid, author_id uuid, username text, avatar_url text, body text, images text[], created_at timestamptz, edited boolean, mine boolean,
               show_views boolean, shown_views integer, generated integer, my_given integer, can_undo boolean, claim_amount integer, claimed boolean, claim_open boolean, official boolean)
language plpgsql security definer set search_path = public
as $$
declare uid uuid := auth.uid(); floor_views integer; after_days integer;
begin
  if uid is null then raise exception 'Sign in first'; end if;
  select views_from, claim_after_days into floor_views, after_days from public.feed_settings s where s.id = 1;
  return query
    select p.id, case when p.as_snacktic then null else p.author_id end,
           case when p.as_snacktic then 'Snacktic' else coalesce(nullif(pr.username, ''), 'Student') end,
           case when p.as_snacktic then null else pr.avatar_url end, p.body, p.images, p.created_at, p.edited_at is not null,
           p.author_id = uid, p.show_views,
           case
             when p.author_id = uid then public.anon_shown_views(p.views, p.boost_total, p.boost_start, p.boost_days)
             when not p.show_views then null
             when public.anon_shown_views(p.views, p.boost_total, p.boost_start, p.boost_days) < coalesce(floor_views, 0) then null
             else public.anon_shown_views(p.views, p.boost_total, p.boost_start, p.boost_days)
           end,
           (select coalesce(sum(c.amount), 0)::integer from public.feed_contributions c where c.post_id = p.id and c.undone_at is null),
           (select coalesce(sum(c.amount), 0)::integer from public.feed_contributions c where c.post_id = p.id and c.giver_id = uid and c.undone_at is null),
           exists (select 1 from public.feed_contributions c where c.post_id = p.id and c.giver_id = uid and c.undone_at is null and c.refunded_at is null and c.created_at > now() - interval '3 minutes'),
           case when p.author_id = uid and not p.as_snacktic then (select coalesce(sum(c.amount), 0)::integer from public.feed_contributions c where c.post_id = p.id and c.undone_at is null) else 0 end,
           p.claimed_at is not null,
           (p.author_id = uid and not p.as_snacktic and p.claimed_at is null and p.settled_at is null and p.created_at <= now() - make_interval(days => coalesce(after_days, 7))),
           p.as_snacktic
      from public.feed_posts p
      join public.profiles pr on pr.id = p.author_id
     where p.deleted_at is null and p.expires_at > now() and (p_before is null or p.created_at < p_before) and (not coalesce(p_official, false) or p.as_snacktic)
     order by p.created_at desc
     limit greatest(1, least(coalesce(p_limit, 20), 50));
end;
$$;

revoke all on function public.feed_can_post_as_snacktic(), public.owner_snacktic_posters(), public.owner_set_snacktic_poster(uuid, boolean), public.owner_set_snacktic_profile(text, text),
  public.feed_snacktic_profile(), public.feed_create_post(text, text[], boolean), public.feed_list(integer, timestamptz, boolean) from public, anon;
grant execute on function public.feed_can_post_as_snacktic(), public.owner_snacktic_posters(), public.owner_set_snacktic_poster(uuid, boolean), public.owner_set_snacktic_profile(text, text),
  public.feed_snacktic_profile(), public.feed_create_post(text, text[], boolean), public.feed_list(integer, timestamptz, boolean) to authenticated;
notify pgrst, 'reload schema';
