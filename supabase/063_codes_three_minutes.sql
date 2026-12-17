-- 063: a Play Together code (and its QR) now works for 3 minutes instead of 10. Safe to run more than once.
create or replace function public.duo_join(p_code text) returns jsonb
language plpgsql security definer set search_path = public
as $$
declare v_user uuid := auth.uid(); m public.duo_matches;
begin
  if v_user is null then raise exception 'Sign in to play'; end if;
  if (select suspended from public.profiles where id = v_user) then raise exception 'Your account is suspended'; end if;
  select * into m from public.duo_matches where code = btrim(p_code) and status = 'waiting' and created_at > now() - interval '3 minutes' for update;
  if not found then raise exception 'That code is not open. Check it, or ask for a new one'; end if;
  if m.host_id = v_user then raise exception 'That is your own match. Share the code with a friend'; end if;
  if exists (select 1 from public.duo_matches where (host_id = v_user or guest_id = v_user) and status = 'playing' and moved_at > now() - interval '10 minutes') then
    raise exception 'You are already in a match';
  end if;
  if exists (select 1 from public.account_devices a join public.account_devices b on a.device_id = b.device_id
             where a.user_id = v_user and b.user_id = m.host_id) then
    raise exception 'You need to play on your own phone, against someone else';
  end if;
  update public.duo_matches set guest_id = v_user, status = 'playing', moved_at = now() where id = m.id returning * into m;
  return public.duo_view(m);
end;
$$;


create or replace function public.duo_my_active() returns jsonb
language plpgsql security definer set search_path = public stable
as $$
declare v_user uuid := auth.uid(); m public.duo_matches;
begin
  if v_user is null then return null; end if;
  select * into m from public.duo_matches
    where (host_id = v_user or guest_id = v_user)
      and ((status = 'waiting' and host_id = v_user and created_at > now() - interval '3 minutes')
        or (status = 'playing' and moved_at > now() - interval '10 minutes'))
    order by created_at desc limit 1;
  if not found then return null; end if;
  return public.duo_view(m);
end;
$$;
revoke all on function public.duo_my_active() from public, anon;
grant execute on function public.duo_my_active() to authenticated;
notify pgrst, 'reload schema';
