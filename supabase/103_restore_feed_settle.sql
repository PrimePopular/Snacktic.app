-- 103: puts the feed_settle function back to the current version (unclaimed points go to the Snacktic pool).
-- Needed only because 079 was run after 084 and put the older 'expire' version back. Safe to run twice.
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
notify pgrst, 'reload schema';
