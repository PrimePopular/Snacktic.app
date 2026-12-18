-- 066: making someone an admin or content editor now gives them the matching badge (they claim it within 3 days; access starts when they do).
-- Taking access away removes the badge and the access straight away. The "Helper" badge is renamed "Content editor". Safe to run more than once. Run after 065.

update public.badge_types set name = 'Content editor', description = 'Lets you post announcements, billboards and events.' where slug = 'helper';

create or replace function public.badge_offer(p_type uuid, p_user uuid) returns void
language plpgsql security definer set search_path = public
as $$
declare t public.badge_types; v_serial integer;
begin
  select * into t from public.badge_types where id = p_type for update;
  if not found then raise exception 'No such badge'; end if;
  if exists (select 1 from public.member_badges where type_id = p_type and user_id = p_user) then return; end if;
  select min(s) into v_serial from generate_series(1, coalesce(t.max_supply, (select count(*) + 1 from public.member_badges where type_id = p_type)::integer)) s
    where not exists (select 1 from public.member_badges where type_id = p_type and serial = s);
  if v_serial is null then raise exception 'All % of this badge have been given out', t.max_supply; end if;
  insert into public.member_badges (type_id, user_id, serial, granted_by) values (p_type, p_user, v_serial, auth.uid());
end;
$$;
revoke all on function public.badge_offer(uuid, uuid) from public, anon, authenticated;

create or replace function public.owner_set_role(p_email text, p_role text)
returns text
language plpgsql security definer set search_path = public
as $$
declare
  v_id uuid; v_current text; v_username text; v_admin uuid; v_editor uuid;
begin
  if not public.is_owner() then raise exception 'Owner only'; end if;
  if p_role not in ('admin', 'editor', 'student') then raise exception 'Role must be admin, editor or student'; end if;
  select u.id into v_id from auth.users u where lower(u.email) = lower(trim(p_email));
  if v_id is null then raise exception 'No account with that email. They need to sign up first.'; end if;
  select role, username into v_current, v_username from public.profiles where id = v_id;
  if v_current is null then raise exception 'No account with that email. They need to sign up first.'; end if;
  if v_current = 'owner' then raise exception 'The owner role cannot be changed here'; end if;
  perform public.badge_expire_offers();
  select id into v_admin from public.badge_types where slug = 'admin';
  select id into v_editor from public.badge_types where slug = 'helper';
  if p_role = 'student' then
    delete from public.member_badges where user_id = v_id and type_id in (v_admin, v_editor);
    update public.profiles set role = 'student' where id = v_id;
  else
    -- Hand over the matching badge; the other access badge goes. Access starts when they claim it.
    delete from public.member_badges where user_id = v_id and type_id = case when p_role = 'admin' then v_editor else v_admin end;
    perform public.badge_offer(case when p_role = 'admin' then v_admin else v_editor end, v_id);
  end if;
  return v_username;
end;
$$;
revoke all on function public.owner_set_role(text, text) from public, anon;
grant execute on function public.owner_set_role(text, text) to authenticated;

notify pgrst, 'reload schema';
