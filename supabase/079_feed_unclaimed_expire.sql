-- 079: points on a post that is never claimed simply expire (they are not given back). Deleting a post before it is claimed still gives the points back.
-- Run after 078. Safe to run twice.
create or replace function public.feed_settle() returns integer
language plpgsql security definer set search_path = public
as $$
declare r record; n integer := 0; after_days integer; win integer;
begin
  if auth.uid() is null then return 0; end if;
  select claim_after_days, claim_window_days into after_days, win from public.feed_settings where id = 1;
  for r in select id from public.feed_posts
            where claimed_at is null and settled_at is null and deleted_at is null
              and created_at < now() - make_interval(days => coalesce(after_days, 7) + coalesce(win, 14))
            order by created_at limit 50 loop
    update public.feed_contributions set refunded_at = now() where post_id = r.id and undone_at is null and refunded_at is null;  -- closed, nobody can undo
    update public.feed_posts set settled_at = now() where id = r.id;
    n := n + 1;
  end loop;
  return n;
end;
$$;
notify pgrst, 'reload schema';
