-- 084: fixes for old posts, and a flag that tells the app a post answers a post that is itself an answer (for the thread line).
-- Run after 083. Safe to run twice.
--  * Old Billboard posts that moved into the feed were closed at once because they were old. They now count their days from the day they moved.
--  * Posts that were closed by mistake are opened again.

alter table public.feed_posts add column if not exists live_from timestamptz;
update public.feed_posts set live_from = now() where source_billboard is not null and live_from is null;
update public.feed_posts set settled_at = null where source_billboard is not null;
delete from public.snacktic_pool where post_id in (select id from public.feed_posts where source_billboard is not null);
update public.feed_contributions set refunded_at = null where refunded_at is not null and undone_at is null and post_id in (select id from public.feed_posts where source_billboard is not null);

create or replace function public.feed_settle() returns integer
language plpgsql security definer set search_path = public
as $$
declare r record; n integer := 0; after_days integer; win integer; tot integer;
begin
  if auth.uid() is null then return 0; end if;
  select claim_after_days, claim_window_days into after_days, win from public.feed_settings where id = 1;
  for r in select id from public.feed_posts
            where claimed_at is null and settled_at is null and deleted_at is null
              and greatest(created_at, coalesce(live_from, created_at)) < now() - make_interval(days => coalesce(after_days, 7) + coalesce(win, 14))
            order by created_at limit 50 loop
    select coalesce(sum(amount), 0) into tot from public.feed_contributions where post_id = r.id and undone_at is null and refunded_at is null;
    if tot > 0 then insert into public.snacktic_pool (amount, post_id, note) values (tot, r.id, 'Unclaimed points'); end if;
    update public.feed_contributions set refunded_at = now() where post_id = r.id and undone_at is null and refunded_at is null;
    update public.feed_posts set settled_at = now() where id = r.id;
    n := n + 1;
  end loop;
  return n;
end;
$$;

drop function if exists public.feed_list(integer, timestamptz, boolean);
drop function if exists public.feed_thread(uuid);
drop function if exists public.feed_user_posts(uuid, text, timestamptz, integer);
drop function if exists public.feed_rows(uuid[]);

-- Everything a post card needs, for a list of post ids. The caller orders by ord.
drop function if exists public.feed_rows(uuid[]);
create or replace function public.feed_rows(p_ids uuid[])
returns table (id uuid, author_id uuid, username text, avatar_url text, body text, images text[], created_at timestamptz, edited boolean, mine boolean,
               show_views boolean, shown_views integer, generated integer, my_given integer, can_undo boolean, claim_amount integer, claimed boolean, claim_open boolean, official boolean,
               repost_count integer, reply_count integer, my_reposted boolean, my_saved boolean,
               orig_id uuid, orig_username text, orig_avatar text, orig_body text, orig_images text[], orig_official boolean, orig_gone boolean, orig_parent boolean, ord integer)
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
           p.as_snacktic,
           (select count(*)::integer from public.feed_reposts r where r.post_id = p.id),
           (select count(*)::integer from public.feed_posts c where c.reply_to = p.id and c.deleted_at is null),
           exists (select 1 from public.feed_reposts r where r.post_id = p.id and r.user_id = uid),
           exists (select 1 from public.feed_saves v where v.post_id = p.id and v.user_id = uid),
           p.reply_to,
           case when o.id is null then null when o.as_snacktic then 'Snacktic' else coalesce(nullif(op.username, ''), 'Student') end,
           case when o.id is null or o.as_snacktic then null else op.avatar_url end,
           case when o.deleted_at is null then o.body else null end,
           case when o.deleted_at is null then o.images else null end,
           coalesce(o.as_snacktic, false),
           (p.reply_to is not null and (o.id is null or o.deleted_at is not null)),
           (o.reply_to is not null),
           array_position(p_ids, p.id)
      from public.feed_posts p
      join public.profiles pr on pr.id = p.author_id
      left join public.feed_posts o on o.id = p.reply_to
      left join public.profiles op on op.id = o.author_id
     where p.id = any (p_ids) and p.deleted_at is null and p.expires_at > now();
end;
$$;

-- The timeline: newest first, or only Snacktic's posts.
drop function if exists public.feed_list(integer, timestamptz, boolean);
create or replace function public.feed_list(p_limit integer default 20, p_before timestamptz default null, p_official boolean default false)
returns table (id uuid, author_id uuid, username text, avatar_url text, body text, images text[], created_at timestamptz, edited boolean, mine boolean,
               show_views boolean, shown_views integer, generated integer, my_given integer, can_undo boolean, claim_amount integer, claimed boolean, claim_open boolean, official boolean,
               repost_count integer, reply_count integer, my_reposted boolean, my_saved boolean,
               orig_id uuid, orig_username text, orig_avatar text, orig_body text, orig_images text[], orig_official boolean, orig_gone boolean, orig_parent boolean, ord integer)
language plpgsql security definer set search_path = public
as $$
declare ids uuid[];
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  select coalesce(array_agg(x.id order by x.created_at desc), '{}') into ids from (
    select p.id, p.created_at from public.feed_posts p
     where p.deleted_at is null and p.expires_at > now() and (p_before is null or p.created_at < p_before) and (not coalesce(p_official, false) or p.as_snacktic)
     order by p.created_at desc limit greatest(1, least(coalesce(p_limit, 20), 50))) x;
  return query select * from public.feed_rows(ids) order by ord;
end;
$$;

-- A thread: the posts above (oldest first), the post itself, then its direct responses.
create or replace function public.feed_thread(p_post uuid)
returns table (id uuid, author_id uuid, username text, avatar_url text, body text, images text[], created_at timestamptz, edited boolean, mine boolean,
               show_views boolean, shown_views integer, generated integer, my_given integer, can_undo boolean, claim_amount integer, claimed boolean, claim_open boolean, official boolean,
               repost_count integer, reply_count integer, my_reposted boolean, my_saved boolean,
               orig_id uuid, orig_username text, orig_avatar text, orig_body text, orig_images text[], orig_official boolean, orig_gone boolean, orig_parent boolean, ord integer)
language plpgsql security definer set search_path = public
as $$
declare up uuid[]; below uuid[];
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  with recursive chain(id, parent, depth) as (
    select p.id, p.reply_to, 0 from public.feed_posts p where p.id = p_post
    union all
    select q.id, q.reply_to, c.depth + 1 from public.feed_posts q join chain c on q.id = c.parent where c.depth < 12 and q.deleted_at is null
  )
  select coalesce(array_agg(chain.id order by chain.depth desc), '{}') into up from chain where chain.depth > 0;
  select coalesce(array_agg(r.id order by r.created_at), '{}') into below from (
    select c.id, c.created_at from public.feed_posts c where c.reply_to = p_post and c.deleted_at is null order by c.created_at limit 60) r;
  -- the rows come back with their own ord, so number them by position in the combined list
  return query select f.id, f.author_id, f.username, f.avatar_url, f.body, f.images, f.created_at, f.edited, f.mine, f.show_views, f.shown_views, f.generated, f.my_given, f.can_undo,
                      f.claim_amount, f.claimed, f.claim_open, f.official, f.repost_count, f.reply_count, f.my_reposted, f.my_saved,
                      f.orig_id, f.orig_username, f.orig_avatar, f.orig_body, f.orig_images, f.orig_official, f.orig_gone, f.orig_parent, f.ord
                 from public.feed_rows(up || array[p_post] || below) f order by f.ord;
end;
$$;

-- One person's page: their posts, their reposts, or (only for yourself) your saves.
create or replace function public.feed_user_posts(p_user uuid, p_kind text default 'posts', p_before timestamptz default null, p_limit integer default 20)
returns table (id uuid, author_id uuid, username text, avatar_url text, body text, images text[], created_at timestamptz, edited boolean, mine boolean,
               show_views boolean, shown_views integer, generated integer, my_given integer, can_undo boolean, claim_amount integer, claimed boolean, claim_open boolean, official boolean,
               repost_count integer, reply_count integer, my_reposted boolean, my_saved boolean,
               orig_id uuid, orig_username text, orig_avatar text, orig_body text, orig_images text[], orig_official boolean, orig_gone boolean, orig_parent boolean, ord integer)
language plpgsql security definer set search_path = public
as $$
declare ids uuid[]; lim integer := greatest(1, least(coalesce(p_limit, 20), 50));
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  if p_kind = 'reposts' then
    select coalesce(array_agg(x.post_id order by x.at desc), '{}') into ids from (
      select r.post_id, r.created_at as at from public.feed_reposts r join public.feed_posts p on p.id = r.post_id
       where r.user_id = p_user and p.deleted_at is null and (p_before is null or r.created_at < p_before) order by r.created_at desc limit lim) x;
  elsif p_kind = 'saved' then
    if p_user is distinct from auth.uid() then return; end if;
    select coalesce(array_agg(x.post_id order by x.at desc), '{}') into ids from (
      select v.post_id, v.created_at as at from public.feed_saves v join public.feed_posts p on p.id = v.post_id
       where v.user_id = p_user and p.deleted_at is null and (p_before is null or v.created_at < p_before) order by v.created_at desc limit lim) x;
  else
    select coalesce(array_agg(x.id order by x.created_at desc), '{}') into ids from (
      select p.id, p.created_at from public.feed_posts p
       where p.author_id = p_user and not p.as_snacktic and p.deleted_at is null and p.expires_at > now() and (p_before is null or p.created_at < p_before)
       order by p.created_at desc limit lim) x;
  end if;
  return query select * from public.feed_rows(ids) order by ord;
end;
$$;


revoke all on function public.feed_rows(uuid[]), public.feed_list(integer, timestamptz, boolean), public.feed_thread(uuid), public.feed_user_posts(uuid, text, timestamptz, integer), public.feed_settle() from public, anon;
grant execute on function public.feed_list(integer, timestamptz, boolean), public.feed_thread(uuid), public.feed_user_posts(uuid, text, timestamptz, integer), public.feed_settle() to authenticated;
notify pgrst, 'reload schema';
