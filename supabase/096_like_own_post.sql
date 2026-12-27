-- 096: you can like your own post. Run after 095. Safe to run twice.
-- The points go into the post's pool like any other like, and you collect the pool later, so nothing is created.
-- (The Feed's ranking ignores a poster's own like, so it cannot lift a post.)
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
  if exists (select 1 from public.feed_contributions where post_id = p_post and giver_id = uid and undone_at is null) then raise exception 'You already gave to this post'; end if;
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
revoke all on function public.feed_contribute(uuid, integer) from public, anon;
grant execute on function public.feed_contribute(uuid, integer) to authenticated;
notify pgrst, 'reload schema';
