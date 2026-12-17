-- 062: lets a student find the match they are in (waiting for a friend, or live) so they can come back to it.
-- Safe to run more than once.
create or replace function public.duo_my_active() returns jsonb
language plpgsql security definer set search_path = public stable
as $$
declare v_user uuid := auth.uid(); m public.duo_matches;
begin
  if v_user is null then return null; end if;
  select * into m from public.duo_matches
    where (host_id = v_user or guest_id = v_user)
      and ((status = 'waiting' and host_id = v_user and created_at > now() - interval '10 minutes')
        or (status = 'playing' and moved_at > now() - interval '10 minutes'))
    order by created_at desc limit 1;
  if not found then return null; end if;
  return public.duo_view(m);
end;
$$;
revoke all on function public.duo_my_active() from public, anon;
grant execute on function public.duo_my_active() to authenticated;
notify pgrst, 'reload schema';
