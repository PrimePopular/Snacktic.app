-- 070: badge names/ids are tidied automatically (spaces and capitals no longer cause an error), and the owner gets a one-of-one Founder badge.
-- The Founder badge cannot be passed on or taken back, and only one can exist. Safe to run more than once. Run after 069.

create or replace function public.owner_save_badge_type(
  p_slug text, p_name text, p_description text, p_emoji text, p_color text, p_grants_role text, p_abilities text[],
  p_max_supply integer, p_transferable boolean, p_reclaimable boolean, p_lock_days integer, p_requirement_note text, p_active boolean
) returns uuid
language plpgsql security definer set search_path = public
as $$
declare v_id uuid;
begin
  if not coalesce(public.is_owner(), false) then raise exception 'Owner only'; end if;
  insert into public.badge_types (slug, name, description, emoji, color, grants_role, abilities, max_supply, transferable, reclaimable, lock_days, requirement_note, active)
  values (trim(both '-' from regexp_replace(lower(trim(p_slug)), '[^a-z0-9]+', '-', 'g')), trim(p_name), coalesce(p_description, ''), coalesce(nullif(p_emoji, ''), '🏅'), coalesce(nullif(p_color, ''), '#f28c28'),
          nullif(p_grants_role, ''), coalesce(p_abilities, '{}'), p_max_supply, coalesce(p_transferable, true), coalesce(p_reclaimable, false),
          coalesce(p_lock_days, 100), coalesce(p_requirement_note, ''), coalesce(p_active, true))
  on conflict (slug) do update set name = excluded.name, description = excluded.description, emoji = excluded.emoji, color = excluded.color,
    grants_role = excluded.grants_role, abilities = excluded.abilities, max_supply = excluded.max_supply, transferable = excluded.transferable,
    reclaimable = excluded.reclaimable, lock_days = excluded.lock_days, requirement_note = excluded.requirement_note, active = excluded.active
  returning id into v_id;
  -- The limit can never be set below what has already been given out.
  if (select max_supply from public.badge_types where id = v_id) < (select count(*) from public.member_badges where type_id = v_id) then
    raise exception 'The limit is lower than the number already given out';
  end if;
  if (select grants_role from public.badge_types where id = v_id) is not null then
    perform public.badge_apply_role(user_id) from public.member_badges where type_id = v_id;
  end if;
  return v_id;
end;
$$;
grant execute on function public.owner_save_badge_type(text, text, text, text, text, text, text[], integer, boolean, boolean, integer, text, boolean) to authenticated;

insert into public.badge_types (slug, name, description, emoji, color, grants_role, abilities, max_supply, transferable, reclaimable, requirement_note)
values ('founder', 'Founder', 'The one and only. Made Snacktic.', '👑', '#7b3fe4', null, '{}', 1, false, false, 'Only one will ever exist.')
on conflict (slug) do nothing;

insert into public.member_badges (type_id, user_id, serial, status, accepted_at)
select (select id from public.badge_types where slug = 'founder'), p.id, 1, 'active', now()
from (select id from public.profiles where role = 'owner' order by hidden desc, id limit 1) p
where not exists (select 1 from public.member_badges m where m.type_id = (select id from public.badge_types where slug = 'founder'));

notify pgrst, 'reload schema';
