-- 087: owner tool to remove the old Billboard posts that were copied into the Feed (083).
-- Run after 086. Safe to run twice. Nothing runs by itself: the owner taps the button in Admin > Spread.
-- Points anyone gave to those posts are refunded, as when a post is deleted.

create or replace function public.owner_delete_billboard_posts() returns integer
language plpgsql security definer set search_path = public
as $$
declare r record; n integer := 0;
begin
  if not coalesce(public.is_owner(), false) then raise exception 'Owner only'; end if;
  for r in select id, claimed_at from public.feed_posts where source_billboard is not null and deleted_at is null loop
    update public.feed_posts set deleted_at = now() where id = r.id;
    if r.claimed_at is null then perform public.feed_refund_post(r.id, 'An old Billboard post was removed'); end if;
    n := n + 1;
  end loop;
  return n;
end;
$$;
revoke all on function public.owner_delete_billboard_posts() from public, anon;
grant execute on function public.owner_delete_billboard_posts() to authenticated;
notify pgrst, 'reload schema';
