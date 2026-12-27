-- 095: the Feed keeps its order. The little bit of luck in the ranking now stays the same for an hour for each person and post,
-- so reloading after a like no longer shuffles the page. Run after 094. Safe to run twice.

-- The timeline: newest first; inside each page, posts the person is likely to care about move up. Snacktic-only view and guests: plain order.
drop function if exists public.feed_list(integer, timestamptz, boolean);
create or replace function public.feed_list(p_limit integer default 20, p_before timestamptz default null, p_official boolean default false)
returns table (id uuid, author_id uuid, username text, avatar_url text, body text, images text[], created_at timestamptz, edited boolean, mine boolean,
               show_views boolean, shown_views integer, generated integer, my_given integer, can_undo boolean, claim_amount integer, claimed boolean, claim_open boolean, official boolean,
               repost_count integer, reply_count integer, my_reposted boolean, my_saved boolean,
               orig_id uuid, orig_username text, orig_avatar text, orig_body text, orig_images text[], orig_official boolean, orig_gone boolean, orig_parent boolean, ord integer)
language plpgsql security definer set search_path = public
as $$
declare ids uuid[]; uid uuid := auth.uid();
begin
  if uid is null or coalesce(p_official, false) then
    select coalesce(array_agg(x.id order by x.created_at desc), '{}') into ids from (
      select p.id, p.created_at from public.feed_posts p
       where p.deleted_at is null and p.expires_at > now() and (p_before is null or p.created_at < p_before) and (not coalesce(p_official, false) or p.as_snacktic)
       order by p.created_at desc limit greatest(1, least(coalesce(p_limit, 20), 50))) x;
  else
    select coalesce(array_agg(x.id order by x.rank desc), '{}') into ids from (
      select c.id,
             least(public.post_affinity(uid, c.topics), 12) / 6.0
             + 1.0 / (1 + extract(epoch from (now() - c.created_at)) / 3600.0 / 24)
             + least(ln(1 + c.views + 5 * (select count(*) from public.feed_contributions k where k.post_id = c.id and k.undone_at is null and k.giver_id <> c.author_id)), 4) / 8.0
             + ((abs(hashtext(c.id::text || uid::text || to_char(now(), 'YYYYMMDDHH24')))::numeric % 1000) / 1000.0) * 0.7 as rank
        from (select p.id, p.created_at, p.topics, p.views, p.author_id from public.feed_posts p
               where p.deleted_at is null and p.expires_at > now() and (p_before is null or p.created_at < p_before)
               order by p.created_at desc limit greatest(1, least(coalesce(p_limit, 20), 50))) c) x;
  end if;
  return query select * from public.feed_rows(ids) order by ord;
end;
$$;

revoke all on function public.feed_list(integer, timestamptz, boolean) from public;
grant execute on function public.feed_list(integer, timestamptz, boolean) to anon, authenticated;
notify pgrst, 'reload schema';
