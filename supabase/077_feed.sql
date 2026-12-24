-- 077: the feed ("Spread"), part 1. Posts with pictures, real views, a switch to hide views, and the owner's slow view boost.
-- Run once in the Supabase SQL editor. Safe to run twice. Needs 055 (anon_shown_views) and 076 (profile picture column; added here too if missing).
alter table public.profiles add column if not exists avatar_url text;

create table if not exists public.feed_posts (
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null references public.profiles(id) on delete cascade,
  body text not null default '' check (char_length(body) <= 500),
  images text[] not null default '{}' check (coalesce(array_length(images, 1), 0) <= 4),
  show_views boolean not null default true,
  views integer not null default 0,              -- REAL views only
  boost_total integer not null default 0,        -- the owner's extra views, shown on top of the real ones, rising slowly
  boost_start timestamptz,
  boost_days numeric not null default 3,
  created_at timestamptz not null default now(),
  edited_at timestamptz,
  expires_at timestamptz not null default now() + interval '60 days',
  deleted_at timestamptz,
  check (char_length(btrim(body)) > 0 or coalesce(array_length(images, 1), 0) > 0)
);
create index if not exists feed_posts_new on public.feed_posts (created_at desc) where deleted_at is null;
create index if not exists feed_posts_author on public.feed_posts (author_id, created_at desc);
alter table public.feed_posts enable row level security;   -- no direct access: everything goes through the functions below

create table if not exists public.feed_views (
  post_id uuid not null references public.feed_posts(id) on delete cascade,
  viewer_id uuid not null references public.profiles(id) on delete cascade,
  seen_at timestamptz not null default now(),
  primary key (post_id, viewer_id)
);
alter table public.feed_views enable row level security;

-- One row: from how many views a post shows its number to other people (0 = always).
create table if not exists public.feed_settings (id integer primary key check (id = 1), views_from integer not null default 0);
insert into public.feed_settings (id) values (1) on conflict do nothing;
alter table public.feed_settings enable row level security;

create or replace function public.feed_create_post(p_body text, p_images text[] default '{}') returns uuid
language plpgsql security definer set search_path = public
as $$
declare uid uuid := auth.uid(); new_id uuid; sus boolean;
begin
  if uid is null then raise exception 'Sign in first'; end if;
  select coalesce(suspended, false) into sus from public.profiles where id = uid;
  if sus then raise exception 'Your account is suspended'; end if;
  if (select count(*) from public.feed_posts where author_id = uid and created_at > now() - interval '1 day') >= 20 then
    raise exception 'That is plenty for today. Come back tomorrow.';
  end if;
  -- pictures must live in this person's own folder of the feed bucket
  if exists (select 1 from unnest(coalesce(p_images, '{}')) i where split_part(i, '/', 1) <> uid::text) then
    raise exception 'Pictures must be your own';
  end if;
  if char_length(btrim(coalesce(p_body, ''))) = 0 and coalesce(array_length(p_images, 1), 0) = 0 then raise exception 'Write something or add a picture first'; end if;
  insert into public.feed_posts (author_id, body, images) values (uid, btrim(coalesce(p_body, '')), coalesce(p_images, '{}')) returning id into new_id;
  return new_id;
end;
$$;

drop function if exists public.feed_list(integer, timestamptz);
create or replace function public.feed_list(p_limit integer default 20, p_before timestamptz default null)
returns table (id uuid, author_id uuid, username text, avatar_url text, body text, images text[], created_at timestamptz, edited boolean, mine boolean, show_views boolean, shown_views integer)
language plpgsql security definer set search_path = public
as $$
declare uid uuid := auth.uid(); floor_views integer;
begin
  if uid is null then raise exception 'Sign in first'; end if;
  select views_from into floor_views from public.feed_settings where feed_settings.id = 1;
  return query
    select p.id, p.author_id,
           coalesce(nullif(pr.username, ''), 'Student'), pr.avatar_url, p.body, p.images, p.created_at, p.edited_at is not null,
           p.author_id = uid, p.show_views,
           case
             when p.author_id = uid then public.anon_shown_views(p.views, p.boost_total, p.boost_start, p.boost_days)
             when not p.show_views then null
             when public.anon_shown_views(p.views, p.boost_total, p.boost_start, p.boost_days) < coalesce(floor_views, 0) then null
             else public.anon_shown_views(p.views, p.boost_total, p.boost_start, p.boost_days)
           end
      from public.feed_posts p
      join public.profiles pr on pr.id = p.author_id
     where p.deleted_at is null and p.expires_at > now()
       and (p_before is null or p.created_at < p_before)
     order by p.created_at desc
     limit greatest(1, least(coalesce(p_limit, 20), 50));
end;
$$;

-- Counts each signed-in person once per post, and never the author.
create or replace function public.feed_record_views(p_ids uuid[]) returns void
language plpgsql security definer set search_path = public
as $$
declare uid uuid := auth.uid(); pid uuid; n integer;
begin
  if uid is null then return; end if;
  foreach pid in array coalesce(p_ids, '{}') loop
    insert into public.feed_views (post_id, viewer_id)
      select p.id, uid from public.feed_posts p where p.id = pid and p.author_id <> uid and p.deleted_at is null
      on conflict do nothing;
    get diagnostics n = row_count;
    if n > 0 then update public.feed_posts set views = views + 1 where id = pid; end if;
  end loop;
end;
$$;

create or replace function public.feed_edit_post(p_id uuid, p_body text) returns void
language plpgsql security definer set search_path = public
as $$
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  if char_length(btrim(coalesce(p_body, ''))) = 0 and not exists (select 1 from public.feed_posts where id = p_id and coalesce(array_length(images, 1), 0) > 0) then
    raise exception 'Say something first';
  end if;
  update public.feed_posts set body = left(btrim(coalesce(p_body, '')), 500), edited_at = now()
   where id = p_id and author_id = auth.uid() and deleted_at is null;
end;
$$;

create or replace function public.feed_delete_post(p_id uuid) returns void
language plpgsql security definer set search_path = public
as $$
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  update public.feed_posts set deleted_at = now()
   where id = p_id and deleted_at is null and (author_id = auth.uid() or coalesce(public.is_admin(), false));
end;
$$;

create or replace function public.feed_set_show_views(p_id uuid, p_show boolean) returns void
language plpgsql security definer set search_path = public
as $$
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  update public.feed_posts set show_views = coalesce(p_show, true) where id = p_id and author_id = auth.uid();
end;
$$;

-- OWNER ONLY ---------------------------------------------------------------
create or replace function public.owner_feed_boost(p_id uuid, p_total integer, p_days numeric default 3) returns void
language plpgsql security definer set search_path = public
as $$
begin
  if not coalesce(public.is_owner(), false) then raise exception 'Owner only'; end if;
  update public.feed_posts
     set boost_total = greatest(0, least(coalesce(p_total, 0), 1000000)),
         boost_days = greatest(0.1, least(coalesce(p_days, 3), 30)),
         boost_start = case when coalesce(p_total, 0) > 0 then now() else null end
   where id = p_id;
end;
$$;

create or replace function public.owner_set_feed_views_from(p_n integer) returns void
language plpgsql security definer set search_path = public
as $$
begin
  if not coalesce(public.is_owner(), false) then raise exception 'Owner only'; end if;
  update public.feed_settings set views_from = greatest(0, least(coalesce(p_n, 0), 100000)) where id = 1;
end;
$$;

create or replace function public.owner_feed_overview()
returns table (id uuid, username text, body text, created_at timestamptz, real_views integer, shown_views integer, boost_total integer, boost_days numeric, show_views boolean, deleted boolean, views_from integer)
language plpgsql security definer set search_path = public
as $$
begin
  if not coalesce(public.is_owner(), false) then raise exception 'Owner only'; end if;
  return query
    select p.id, coalesce(nullif(pr.username, ''), 'Student'), left(p.body, 140), p.created_at, p.views,
           public.anon_shown_views(p.views, p.boost_total, p.boost_start, p.boost_days), p.boost_total, p.boost_days, p.show_views, p.deleted_at is not null,
           (select s.views_from from public.feed_settings s where s.id = 1)
      from public.feed_posts p join public.profiles pr on pr.id = p.author_id
     order by p.created_at desc limit 100;
end;
$$;

-- Old posts leave after 60 days (called whenever the list is opened by an admin tool or a schedule).
create or replace function public.feed_purge() returns integer
language plpgsql security definer set search_path = public
as $$
declare n integer;
begin
  delete from public.feed_posts where expires_at < now() - interval '7 days' or deleted_at < now() - interval '30 days';
  get diagnostics n = row_count;
  return n;
end;
$$;

revoke all on function public.feed_create_post(text, text[]), public.feed_list(integer, timestamptz), public.feed_record_views(uuid[]),
  public.feed_edit_post(uuid, text), public.feed_delete_post(uuid), public.feed_set_show_views(uuid, boolean),
  public.owner_feed_boost(uuid, integer, numeric), public.owner_set_feed_views_from(integer), public.owner_feed_overview(), public.feed_purge() from public, anon;
grant execute on function public.feed_create_post(text, text[]), public.feed_list(integer, timestamptz), public.feed_record_views(uuid[]),
  public.feed_edit_post(uuid, text), public.feed_delete_post(uuid), public.feed_set_show_views(uuid, boolean),
  public.owner_feed_boost(uuid, integer, numeric), public.owner_set_feed_views_from(integer), public.owner_feed_overview() to authenticated;

-- Post pictures: a public bucket, small files, each person writes only inside their own folder.
do $$ begin
  if to_regclass('storage.buckets') is not null then
    insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
    values ('feed', 'feed', true, 400000, array['image/jpeg','image/png','image/webp'])
    on conflict (id) do update set public = true, file_size_limit = 400000, allowed_mime_types = array['image/jpeg','image/png','image/webp'];
    drop policy if exists "feed read" on storage.objects;
    create policy "feed read" on storage.objects for select using (bucket_id = 'feed');
    drop policy if exists "feed insert own" on storage.objects;
    create policy "feed insert own" on storage.objects for insert to authenticated
      with check (bucket_id = 'feed' and (storage.foldername(name))[1] = auth.uid()::text);
    drop policy if exists "feed delete own" on storage.objects;
    create policy "feed delete own" on storage.objects for delete to authenticated
      using (bucket_id = 'feed' and (storage.foldername(name))[1] = auth.uid()::text);
  end if;
end $$;

notify pgrst, 'reload schema';
