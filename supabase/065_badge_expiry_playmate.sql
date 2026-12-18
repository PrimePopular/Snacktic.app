-- 065: (1) a badge that is not claimed within 3 days goes back to the owner; (2) badges can be given by username as well as email;
-- (3) Play Together: typed codes need the Playmate ability (scanning the QR is the normal way in), and playing 20 different people
-- by QR offers the Playmate badge automatically; (4) Helper (content editor) badge holders may also manage announcements.
-- Safe to run more than once. Run after 064.

-- (1) Offers that were not claimed in 3 days are withdrawn.
create or replace function public.badge_expire_offers() returns void
language plpgsql security definer set search_path = public
as $$
begin
  insert into public.badge_activity (user_id, type_id, ability, note)
    select user_id, type_id, 'expired', 'Not claimed in 3 days, so it went back to the owner' from public.member_badges
    where status = 'offered' and granted_at < now() - interval '3 days';
  delete from public.member_badges where status = 'offered' and granted_at < now() - interval '3 days';
end;
$$;
revoke all on function public.badge_expire_offers() from public, anon, authenticated;

create or replace function public.owner_badge_holders(p_type uuid default null) returns jsonb
language plpgsql security definer set search_path = public
as $$
begin
  if not coalesce(public.is_owner(), false) then raise exception 'Owner only'; end if;
  perform public.badge_expire_offers();
  return coalesce((select jsonb_agg(jsonb_build_object('id', m.id, 'typeId', m.type_id, 'badge', t.name, 'emoji', t.emoji, 'user', p.username,
    'serial', m.serial, 'status', m.status, 'since', coalesce(m.accepted_at, m.granted_at), 'lockedUntil', m.locked_until,
    'reclaimable', t.reclaimable, 'expiresAt', case when m.status = 'offered' then m.granted_at + interval '3 days' end) order by t.name, m.serial)
    from public.member_badges m join public.badge_types t on t.id = m.type_id join public.profiles p on p.id = m.user_id
    where p_type is null or m.type_id = p_type), '[]'::jsonb);
end;
$$;
create or replace function public.owner_badge_types() returns jsonb
language plpgsql security definer set search_path = public
as $$
begin
  if not coalesce(public.is_owner(), false) then raise exception 'Owner only'; end if;
  perform public.badge_expire_offers();
  return coalesce((select jsonb_agg(jsonb_build_object(
    'id', t.id, 'slug', t.slug, 'name', t.name, 'description', t.description, 'emoji', t.emoji, 'color', t.color,
    'grantsRole', t.grants_role, 'abilities', t.abilities, 'maxSupply', t.max_supply, 'transferable', t.transferable,
    'reclaimable', t.reclaimable, 'lockDays', t.lock_days, 'requirementNote', t.requirement_note, 'active', t.active,
    'held', (select count(*) from public.member_badges m where m.type_id = t.id)) order by t.created_at)
    from public.badge_types t), '[]'::jsonb);
end;
$$;
create or replace function public.my_special_badges() returns jsonb
language plpgsql security definer set search_path = public
as $$
declare v_user uuid := auth.uid();
begin
  if v_user is null then return jsonb_build_object('badges', '[]'::jsonb, 'incoming', '[]'::jsonb); end if;
  perform public.badge_expire_offers();
  return jsonb_build_object(
    'badges', coalesce((select jsonb_agg(jsonb_build_object('id', m.id, 'slug', t.slug, 'name', t.name, 'description', t.description, 'emoji', t.emoji,
      'color', t.color, 'abilities', t.abilities, 'serial', m.serial, 'status', m.status, 'transferable', t.transferable, 'lockedUntil', m.locked_until,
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
create or replace function public.claim_special_badge(p_id uuid) returns void
language plpgsql security definer set search_path = public
as $$
declare m public.member_badges; t public.badge_types;
begin
  perform public.badge_expire_offers();
  select * into m from public.member_badges where id = p_id and user_id = auth.uid() and status = 'offered' for update;
  if not found then raise exception 'Nothing to claim'; end if;
  select * into t from public.badge_types where id = m.type_id;
  update public.member_badges set status = 'active', accepted_at = now() where id = m.id;
  if t.grants_role is not null then perform public.badge_apply_role(m.user_id); end if;
  insert into public.badge_activity (user_id, type_id, ability, note) values (m.user_id, t.id, 'claimed', 'Accepted the badge');
end;
$$;
create or replace function public.owner_grant_badge(p_type uuid, p_email text) returns text
language plpgsql security definer set search_path = public
as $$
declare v_user uuid; v_name text; t public.badge_types; v_serial integer;
begin
  if not coalesce(public.is_owner(), false) then raise exception 'Owner only'; end if;
  perform public.badge_expire_offers();
  select * into t from public.badge_types where id = p_type for update;
  if not found then raise exception 'No such badge'; end if;
  if position('@' in p_email) > 0 then
    select u.id into v_user from auth.users u where lower(u.email) = lower(trim(p_email));
  else
    select id into v_user from public.profiles where lower(username) = lower(trim(p_email));
  end if;
  select username into v_name from public.profiles where id = v_user;
  if v_user is null or v_name is null then raise exception 'No account with that email or username. They need to sign up first.'; end if;
  if exists (select 1 from public.member_badges where type_id = p_type and user_id = v_user) then raise exception 'They already hold this badge'; end if;
  select min(s) into v_serial from generate_series(1, coalesce(t.max_supply, (select count(*) + 1 from public.member_badges where type_id = p_type)::integer)) s
    where not exists (select 1 from public.member_badges where type_id = p_type and serial = s);
  if v_serial is null then raise exception 'All % of this badge have been given out', t.max_supply; end if;
  insert into public.member_badges (type_id, user_id, serial, granted_by) values (p_type, v_user, v_serial, auth.uid());
  return v_name;
end;
$$;

-- (3) Play Together
alter table public.duo_matches add column if not exists joined_via text not null default 'code' check (joined_via in ('qr', 'code'));

create or replace function public.duo_check_playmate(p_user uuid) returns void
language plpgsql security definer set search_path = public
as $$
declare t public.badge_types; v_count integer; v_serial integer;
begin
  select * into t from public.badge_types where slug = 'playmate' and active;
  if not found then return; end if;
  if exists (select 1 from public.member_badges where type_id = t.id and user_id = p_user) then return; end if;
  select count(distinct case when host_id = p_user then guest_id else host_id end) into v_count from public.duo_matches
    where joined_via = 'qr' and status in ('playing', 'finished') and (host_id = p_user or guest_id = p_user) and guest_id is not null;
  if v_count < 20 then return; end if;
  select min(s) into v_serial from generate_series(1, coalesce(t.max_supply, (select count(*) + 1 from public.member_badges where type_id = t.id)::integer)) s
    where not exists (select 1 from public.member_badges where type_id = t.id and serial = s);
  if v_serial is null then return; end if;
  insert into public.member_badges (type_id, user_id, serial) values (t.id, p_user, v_serial);
end;
$$;
revoke all on function public.duo_check_playmate(uuid) from public, anon, authenticated;

drop function if exists public.duo_join(text);
create or replace function public.duo_join(p_code text, p_via text default 'code') returns jsonb
language plpgsql security definer set search_path = public
as $$
declare v_user uuid := auth.uid(); m public.duo_matches; v_via text := case when p_via = 'qr' then 'qr' else 'code' end;
begin
  if v_user is null then raise exception 'Sign in to play'; end if;
  if (select suspended from public.profiles where id = v_user) then raise exception 'Your account is suspended'; end if;
  if v_via = 'code' and not public.has_ability('remote_play') then
    raise exception 'Scan your friend''s QR code to join. Typing a code unlocks with the Playmate badge.';
  end if;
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
  update public.duo_matches set guest_id = v_user, status = 'playing', moved_at = now(), joined_via = v_via where id = m.id returning * into m;
  if v_via = 'qr' then
    perform public.duo_check_playmate(m.host_id);
    perform public.duo_check_playmate(v_user);
  end if;
  return public.duo_view(m);
end;
$$;
revoke all on function public.duo_join(text, text) from public, anon;
grant execute on function public.duo_join(text, text) to authenticated;

-- (4) Helpers (content editors) can also manage announcements.
drop policy if exists "announcements editor all" on public.announcements;
create policy "announcements editor all" on public.announcements for all to authenticated
  using (public.is_editor()) with check (public.is_editor());

-- Can the signed-in person type a code? (the app hides the code box when not)
create or replace function public.can_use_codes() returns boolean
language sql stable security definer set search_path = public
as $$ select public.has_ability('remote_play'); $$;
revoke all on function public.can_use_codes() from public, anon;
grant execute on function public.can_use_codes() to authenticated;

notify pgrst, 'reload schema';
