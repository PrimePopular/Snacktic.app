-- 067: (1) everyone who is already an admin or content editor gets the matching badge (already accepted) if they do not have one yet;
-- (2) badges tell the app what access they give, so the app can describe it in plain words. Safe to run more than once. Run after 066.

insert into public.member_badges (type_id, user_id, serial, status, accepted_at)
select bt.id, p.id,
       (row_number() over (partition by p.role order by p.id))::integer + coalesce((select max(serial) from public.member_badges m2 where m2.type_id = bt.id), 0),
       'active', now()
from public.profiles p
join public.badge_types bt on bt.slug = case p.role when 'admin' then 'admin' else 'helper' end
where p.role in ('admin', 'editor')
  and not exists (select 1 from public.member_badges m join public.badge_types t on t.id = m.type_id where m.user_id = p.id and t.slug in ('admin', 'helper'));

update public.badge_types set description = 'You are trusted to look after Snacktic. This badge opens the admin area.' where slug = 'admin';
update public.badge_types set description = 'You help keep Snacktic fresh by posting announcements, billboards and events.' where slug = 'helper';

create or replace function public.my_special_badges() returns jsonb
language plpgsql security definer set search_path = public
as $$
declare v_user uuid := auth.uid();
begin
  if v_user is null then return jsonb_build_object('badges', '[]'::jsonb, 'incoming', '[]'::jsonb); end if;
  perform public.badge_expire_offers();
  return jsonb_build_object(
    'badges', coalesce((select jsonb_agg(jsonb_build_object('id', m.id, 'slug', t.slug, 'name', t.name, 'description', t.description, 'emoji', t.emoji,
      'color', t.color, 'abilities', t.abilities, 'grantsRole', t.grants_role, 'serial', m.serial, 'status', m.status, 'transferable', t.transferable, 'lockedUntil', m.locked_until,
      'limited', t.max_supply is not null, 'maxSupply', t.max_supply,
      'expiresAt', case when m.status = 'offered' then m.granted_at + interval '3 days' end,
      'pendingTo', (select p2.username from public.badge_transfers x join public.profiles p2 on p2.id = x.to_user where x.member_badge_id = m.id and x.status = 'pending' limit 1))
      order by m.granted_at) from public.member_badges m join public.badge_types t on t.id = m.type_id where m.user_id = v_user and t.active), '[]'::jsonb),
    'incoming', coalesce((select jsonb_agg(jsonb_build_object('id', x.id, 'badge', t.name, 'emoji', t.emoji, 'color', t.color, 'slug', t.slug, 'serial', m.serial,
      'from', p.username) order by x.created_at)
      from public.badge_transfers x join public.member_badges m on m.id = x.member_badge_id join public.badge_types t on t.id = m.type_id
      join public.profiles p on p.id = x.from_user where x.to_user = v_user and x.status = 'pending'), '[]'::jsonb));
end;
$$;
notify pgrst, 'reload schema';
