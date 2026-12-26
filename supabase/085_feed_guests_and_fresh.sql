-- 085: guests can read the Feed, and the Feed can bring older popular posts back.
-- Run after 084. Safe to run twice.
--  * feed_rows, feed_list and feed_thread no longer demand a signed-in person. Without one, nothing is "mine", given, saved or reposted.
--    Writing (posting, giving points, reposting, saving) still needs an account. Pages of single people stay for signed-in students only.
--  * feed_resurface(n): up to n older posts that people looked at and gave points to, picked at random from the best 25 of the last 14 days.
--    The app mixes them into the first page so the Feed does not look the same every visit.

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
  select views_from, claim_after_days into floor_views, after_days from public.feed_settings s where s.id = 1;
  return query
    select p.id, case when p.as_snacktic then null else p.author_id end,
           case when p.as_snacktic then 'Snacktic' else coalesce(nullif(pr.username, ''), 'Student') end,
           case when p.as_snacktic then null else pr.avatar_url end, p.body, p.images, p.created_at, p.edited_at is not null,
           coalesce(p.author_id = uid, false), p.show_views,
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
           coalesce(p.author_id = uid and not p.as_snacktic and p.claimed_at is null and p.settled_at is null and p.created_at <= now() - make_interval(days => coalesce(after_days, 7)), false),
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


create or replace function public.feed_resurface(p_limit integer default 4)
returns table (id uuid, author_id uuid, username text, avatar_url text, body text, images text[], created_at timestamptz, edited boolean, mine boolean,
               show_views boolean, shown_views integer, generated integer, my_given integer, can_undo boolean, claim_amount integer, claimed boolean, claim_open boolean, official boolean,
               repost_count integer, reply_count integer, my_reposted boolean, my_saved boolean,
               orig_id uuid, orig_username text, orig_avatar text, orig_body text, orig_images text[], orig_official boolean, orig_gone boolean, orig_parent boolean, ord integer)
language plpgsql security definer set search_path = public
as $$
declare ids uuid[];
begin
  select coalesce(array_agg(z.id order by random()), '{}') into ids from (
    select s.id from (
      select p.id,
             (p.views + 5 * (select count(*) from public.feed_contributions c where c.post_id = p.id and c.undone_at is null))::numeric
               / power(extract(epoch from (now() - p.created_at)) / 3600.0 + 2, 0.8) as score
        from public.feed_posts p
       where p.deleted_at is null and p.expires_at > now() and p.reply_to is null
         and p.created_at > now() - interval '14 days' and p.created_at < now() - interval '6 hours'
       order by 2 desc limit 25) s
    order by random() limit greatest(0, least(coalesce(p_limit, 4), 4))) z;
  return query select * from public.feed_rows(ids) order by ord;
end;
$$;

revoke all on function public.feed_rows(uuid[]), public.feed_list(integer, timestamptz, boolean), public.feed_thread(uuid), public.feed_resurface(integer) from public;
grant execute on function public.feed_list(integer, timestamptz, boolean), public.feed_thread(uuid), public.feed_resurface(integer) to anon, authenticated;
revoke all on function public.feed_rows(uuid[]) from anon, authenticated;
notify pgrst, 'reload schema';
