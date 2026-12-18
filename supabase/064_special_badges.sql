-- 064: special badges. A badge carries abilities. The owner creates badge types and gives them out; the person accepts (claims) one;
-- some can be passed on (with a lock before they can move again) and some can be taken back by the owner only.
-- Admin and Helper are badges: holding one gives the matching access (admin / content editor), and losing it takes the access away.
-- Safe to run more than once.

create table if not exists public.badge_types (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9-]{2,40}$'),
  name text not null check (char_length(name) between 2 and 40),
  description text not null default '' check (char_length(description) <= 300),
  emoji text not null default '🏅' check (char_length(emoji) between 1 and 8),
  color text not null default '#f28c28' check (color ~ '^#[0-9a-fA-F]{6}$'),
  grants_role text check (grants_role in ('admin', 'editor')),
  abilities text[] not null default '{}',
  max_supply integer check (max_supply is null or max_supply between 1 and 1000000),
  transferable boolean not null default true,
  reclaimable boolean not null default false,
  lock_days integer not null default 100 check (lock_days between 0 and 3650),
  requirement_note text not null default '' check (char_length(requirement_note) <= 500),
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.member_badges (
  id uuid primary key default gen_random_uuid(),
  type_id uuid not null references public.badge_types(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  serial integer not null check (serial > 0),
  status text not null default 'offered' check (status in ('offered', 'active')),
  granted_by uuid,
  granted_at timestamptz not null default now(),
  accepted_at timestamptz,
  locked_until timestamptz,
  unique (type_id, serial)
);
create index if not exists member_badges_user on public.member_badges(user_id);

create table if not exists public.badge_transfers (
  id uuid primary key default gen_random_uuid(),
  member_badge_id uuid not null references public.member_badges(id) on delete cascade,
  from_user uuid not null references public.profiles(id) on delete cascade,
  to_user uuid not null references public.profiles(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'accepted', 'declined', 'cancelled')),
  created_at timestamptz not null default now(),
  resolved_at timestamptz
);
create index if not exists badge_transfers_to on public.badge_transfers(to_user, status);

create table if not exists public.badge_activity (
  id bigint generated always as identity primary key,
  user_id uuid,
  type_id uuid references public.badge_types(id) on delete set null,
  ability text not null,
  note text not null default '' check (char_length(note) <= 300),
  created_at timestamptz not null default now()
);
create index if not exists badge_activity_time on public.badge_activity(created_at desc);

alter table public.badge_types enable row level security;
alter table public.member_badges enable row level security;
alter table public.badge_transfers enable row level security;
alter table public.badge_activity enable row level security;
revoke all on public.badge_types, public.member_badges, public.badge_transfers, public.badge_activity from public, anon, authenticated;

-- Work out a person's access from the badges they hold. Never touches the owner.
create or replace function public.badge_apply_role(p_user uuid) returns void
language plpgsql security definer set search_path = public
as $$
declare v_role text; v_new text;
begin
  select role into v_role from public.profiles where id = p_user;
  if v_role is null or v_role = 'owner' then return; end if;
  select case when bool_or(t.grants_role = 'admin') then 'admin' when bool_or(t.grants_role = 'editor') then 'editor' end into v_new
    from public.member_badges m join public.badge_types t on t.id = m.type_id
    where m.user_id = p_user and m.status = 'active' and t.active;
  if v_new is not null then
    update public.profiles set role = v_new where id = p_user;
  elsif v_role in ('admin', 'editor') then
    -- Their access came from a badge they no longer hold.
    update public.profiles set role = 'student' where id = p_user;
  end if;
end;
$$;
revoke all on function public.badge_apply_role(uuid) from public, anon, authenticated;

-- Does the signed-in person hold a badge with this ability? (The owner always does.) Other functions use this to check abilities.
create or replace function public.has_ability(p_ability text) returns boolean
language sql stable security definer set search_path = public
as $$
  select coalesce(public.is_owner(), false) or exists (
    select 1 from public.member_badges m join public.badge_types t on t.id = m.type_id
    where m.user_id = auth.uid() and m.status = 'active' and t.active and p_ability = any (t.abilities));
$$;
revoke all on function public.has_ability(text) from public, anon;
grant execute on function public.has_ability(text) to authenticated;

-- Record something a badge holder did with an ability (so the owner can see how abilities are used).
create or replace function public.badge_log(p_ability text, p_note text default '') returns void
language plpgsql security definer set search_path = public
as $$
declare v_type uuid;
begin
  if auth.uid() is null then return; end if;
  select t.id into v_type from public.member_badges m join public.badge_types t on t.id = m.type_id
    where m.user_id = auth.uid() and m.status = 'active' and p_ability = any (t.abilities) limit 1;
  if v_type is null then return; end if;
  insert into public.badge_activity (user_id, type_id, ability, note) values (auth.uid(), v_type, left(p_ability, 60), left(coalesce(p_note, ''), 300));
end;
$$;
revoke all on function public.badge_log(text, text) from public, anon;
grant execute on function public.badge_log(text, text) to authenticated;

-- Owner: list badge types with how many exist.
create or replace function public.owner_badge_types() returns jsonb
language plpgsql stable security definer set search_path = public
as $$
begin
  if not coalesce(public.is_owner(), false) then raise exception 'Owner only'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object(
    'id', t.id, 'slug', t.slug, 'name', t.name, 'description', t.description, 'emoji', t.emoji, 'color', t.color,
    'grantsRole', t.grants_role, 'abilities', t.abilities, 'maxSupply', t.max_supply, 'transferable', t.transferable,
    'reclaimable', t.reclaimable, 'lockDays', t.lock_days, 'requirementNote', t.requirement_note, 'active', t.active,
    'held', (select count(*) from public.member_badges m where m.type_id = t.id)) order by t.created_at)
    from public.badge_types t), '[]'::jsonb);
end;
$$;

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
  values (lower(trim(p_slug)), trim(p_name), coalesce(p_description, ''), coalesce(nullif(p_emoji, ''), '🏅'), coalesce(nullif(p_color, ''), '#f28c28'),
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

-- Owner: offer a badge to a person by email. They see it on screen and claim it.
create or replace function public.owner_grant_badge(p_type uuid, p_email text) returns text
language plpgsql security definer set search_path = public
as $$
declare v_user uuid; v_name text; t public.badge_types; v_serial integer;
begin
  if not coalesce(public.is_owner(), false) then raise exception 'Owner only'; end if;
  select * into t from public.badge_types where id = p_type for update;
  if not found then raise exception 'No such badge'; end if;
  select u.id into v_user from auth.users u where lower(u.email) = lower(trim(p_email));
  select username into v_name from public.profiles where id = v_user;
  if v_user is null or v_name is null then raise exception 'No account with that email. They need to sign up first.'; end if;
  if exists (select 1 from public.member_badges where type_id = p_type and user_id = v_user) then raise exception 'They already hold this badge'; end if;
  select min(s) into v_serial from generate_series(1, coalesce(t.max_supply, (select count(*) + 1 from public.member_badges where type_id = p_type)::integer)) s
    where not exists (select 1 from public.member_badges where type_id = p_type and serial = s);
  if v_serial is null then raise exception 'All % of this badge have been given out', t.max_supply; end if;
  insert into public.member_badges (type_id, user_id, serial, granted_by) values (p_type, v_user, v_serial, auth.uid());
  return v_name;
end;
$$;

-- Owner: take a badge back (only badges marked reclaimable).
create or replace function public.owner_reclaim_badge(p_member_badge uuid) returns void
language plpgsql security definer set search_path = public
as $$
declare m public.member_badges; t public.badge_types;
begin
  if not coalesce(public.is_owner(), false) then raise exception 'Owner only'; end if;
  select * into m from public.member_badges where id = p_member_badge for update;
  if not found then raise exception 'No such badge'; end if;
  select * into t from public.badge_types where id = m.type_id;
  if not t.reclaimable then raise exception 'This kind of badge cannot be taken back'; end if;
  delete from public.member_badges where id = m.id;
  if t.grants_role is not null then perform public.badge_apply_role(m.user_id); end if;
  insert into public.badge_activity (user_id, type_id, ability, note) values (m.user_id, t.id, 'reclaimed', 'Taken back by the owner');
end;
$$;

-- Owner: who holds what, and what they did with it.
create or replace function public.owner_badge_holders(p_type uuid default null) returns jsonb
language plpgsql stable security definer set search_path = public
as $$
begin
  if not coalesce(public.is_owner(), false) then raise exception 'Owner only'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id', m.id, 'typeId', m.type_id, 'badge', t.name, 'emoji', t.emoji, 'user', p.username,
    'serial', m.serial, 'status', m.status, 'since', coalesce(m.accepted_at, m.granted_at), 'lockedUntil', m.locked_until,
    'reclaimable', t.reclaimable) order by t.name, m.serial)
    from public.member_badges m join public.badge_types t on t.id = m.type_id join public.profiles p on p.id = m.user_id
    where p_type is null or m.type_id = p_type), '[]'::jsonb);
end;
$$;

create or replace function public.owner_badge_activity(p_limit integer default 100) returns jsonb
language plpgsql stable security definer set search_path = public
as $$
begin
  if not coalesce(public.is_owner(), false) then raise exception 'Owner only'; end if;
  return coalesce((select jsonb_agg(x) from (
    select jsonb_build_object('at', a.created_at, 'user', p.username, 'badge', t.name, 'ability', a.ability, 'note', a.note) x
    from public.badge_activity a left join public.profiles p on p.id = a.user_id left join public.badge_types t on t.id = a.type_id
    order by a.created_at desc limit least(greatest(coalesce(p_limit, 100), 1), 500)) q), '[]'::jsonb);
end;
$$;

-- Student: my badges, plus transfers waiting for me.
create or replace function public.my_special_badges() returns jsonb
language plpgsql stable security definer set search_path = public
as $$
declare v_user uuid := auth.uid();
begin
  if v_user is null then return jsonb_build_object('badges', '[]'::jsonb, 'incoming', '[]'::jsonb); end if;
  return jsonb_build_object(
    'badges', coalesce((select jsonb_agg(jsonb_build_object('id', m.id, 'slug', t.slug, 'name', t.name, 'description', t.description, 'emoji', t.emoji,
      'color', t.color, 'abilities', t.abilities, 'serial', m.serial, 'status', m.status, 'transferable', t.transferable, 'lockedUntil', m.locked_until,
      'limited', t.max_supply is not null, 'maxSupply', t.max_supply,
      'pendingTo', (select p2.username from public.badge_transfers x join public.profiles p2 on p2.id = x.to_user where x.member_badge_id = m.id and x.status = 'pending' limit 1))
      order by m.granted_at) from public.member_badges m join public.badge_types t on t.id = m.type_id where m.user_id = v_user and t.active), '[]'::jsonb),
    'incoming', coalesce((select jsonb_agg(jsonb_build_object('id', x.id, 'badge', t.name, 'emoji', t.emoji, 'color', t.color, 'slug', t.slug, 'serial', m.serial,
      'from', p.username) order by x.created_at)
      from public.badge_transfers x join public.member_badges m on m.id = x.member_badge_id join public.badge_types t on t.id = m.type_id
      join public.profiles p on p.id = x.from_user where x.to_user = v_user and x.status = 'pending'), '[]'::jsonb));
end;
$$;

-- Student: claim a badge that was offered.
create or replace function public.claim_special_badge(p_id uuid) returns void
language plpgsql security definer set search_path = public
as $$
declare m public.member_badges; t public.badge_types;
begin
  select * into m from public.member_badges where id = p_id and user_id = auth.uid() and status = 'offered' for update;
  if not found then raise exception 'Nothing to claim'; end if;
  select * into t from public.badge_types where id = m.type_id;
  update public.member_badges set status = 'active', accepted_at = now() where id = m.id;
  if t.grants_role is not null then perform public.badge_apply_role(m.user_id); end if;
  insert into public.badge_activity (user_id, type_id, ability, note) values (m.user_id, t.id, 'claimed', 'Accepted the badge');
end;
$$;

-- Student: offer my badge to someone else (by their username). It moves only when they accept.
create or replace function public.transfer_special_badge(p_id uuid, p_username text) returns void
language plpgsql security definer set search_path = public
as $$
declare m public.member_badges; t public.badge_types; v_to uuid;
begin
  select * into m from public.member_badges where id = p_id and user_id = auth.uid() and status = 'active' for update;
  if not found then raise exception 'You do not hold that badge'; end if;
  select * into t from public.badge_types where id = m.type_id;
  if not t.transferable then raise exception 'This badge cannot be passed on'; end if;
  if m.locked_until is not null and m.locked_until > now() then
    raise exception 'This badge can be passed on again after %', to_char(m.locked_until at time zone 'Africa/Lagos', 'DD Mon YYYY');
  end if;
  select id into v_to from public.profiles where lower(username) = lower(trim(p_username));
  if v_to is null then raise exception 'No one has that username'; end if;
  if v_to = m.user_id then raise exception 'That is you'; end if;
  if exists (select 1 from public.member_badges where type_id = m.type_id and user_id = v_to) then raise exception 'They already hold this badge'; end if;
  update public.badge_transfers set status = 'cancelled', resolved_at = now() where member_badge_id = m.id and status = 'pending';
  insert into public.badge_transfers (member_badge_id, from_user, to_user) values (m.id, m.user_id, v_to);
end;
$$;

create or replace function public.cancel_badge_transfer(p_member_badge uuid) returns void
language plpgsql security definer set search_path = public
as $$
begin
  update public.badge_transfers set status = 'cancelled', resolved_at = now() where member_badge_id = p_member_badge and from_user = auth.uid() and status = 'pending';
end;
$$;

-- Student: accept or decline a badge someone is passing to me.
create or replace function public.respond_badge_transfer(p_id uuid, p_accept boolean) returns void
language plpgsql security definer set search_path = public
as $$
declare x public.badge_transfers; m public.member_badges; t public.badge_types;
begin
  select * into x from public.badge_transfers where id = p_id and to_user = auth.uid() and status = 'pending' for update;
  if not found then raise exception 'That offer is no longer open'; end if;
  if not p_accept then
    update public.badge_transfers set status = 'declined', resolved_at = now() where id = x.id;
    return;
  end if;
  select * into m from public.member_badges where id = x.member_badge_id for update;
  if not found or m.user_id <> x.from_user then
    update public.badge_transfers set status = 'cancelled', resolved_at = now() where id = x.id;
    raise exception 'That badge is no longer theirs to pass on';
  end if;
  select * into t from public.badge_types where id = m.type_id;
  if exists (select 1 from public.member_badges where type_id = m.type_id and user_id = x.to_user) then raise exception 'You already hold this badge'; end if;
  update public.member_badges set user_id = x.to_user, accepted_at = now(), locked_until = now() + make_interval(days => t.lock_days) where id = m.id;
  update public.badge_transfers set status = 'accepted', resolved_at = now() where id = x.id;
  if t.grants_role is not null then
    perform public.badge_apply_role(x.from_user);
    perform public.badge_apply_role(x.to_user);
  end if;
  insert into public.badge_activity (user_id, type_id, ability, note) values (x.to_user, t.id, 'transferred', 'Received from another student');
end;
$$;

revoke all on function public.owner_badge_types(), public.owner_badge_holders(uuid), public.owner_badge_activity(integer),
  public.owner_grant_badge(uuid, text), public.owner_reclaim_badge(uuid),
  public.owner_save_badge_type(text, text, text, text, text, text, text[], integer, boolean, boolean, integer, text, boolean),
  public.my_special_badges(), public.claim_special_badge(uuid), public.transfer_special_badge(uuid, text),
  public.cancel_badge_transfer(uuid), public.respond_badge_transfer(uuid, boolean) from public, anon;
grant execute on function public.owner_badge_types(), public.owner_badge_holders(uuid), public.owner_badge_activity(integer),
  public.owner_grant_badge(uuid, text), public.owner_reclaim_badge(uuid),
  public.owner_save_badge_type(text, text, text, text, text, text, text[], integer, boolean, boolean, integer, text, boolean),
  public.my_special_badges(), public.claim_special_badge(uuid), public.transfer_special_badge(uuid, text),
  public.cancel_badge_transfer(uuid), public.respond_badge_transfer(uuid, boolean) to authenticated;

-- Starting badges.
insert into public.badge_types (slug, name, description, emoji, color, grants_role, abilities, max_supply, transferable, reclaimable, requirement_note) values
  ('admin', 'Admin', 'Lets you manage the app''s content and settings you have been given.', '🛡️', '#e0523f', 'admin', '{}', null, true, true, 'Given by the owner.'),
  ('helper', 'Helper', 'Lets you post announcements and billboards.', '🤝', '#2e8b6a', 'editor', '{post_announcements,post_billboards}', null, true, true, 'Given by the owner.'),
  ('ambassador', 'Ambassador', 'One of a few chosen people who speak for Snacktic.', '🌟', '#c2377d', null, '{}', 10, true, true, 'Given by the owner.'),
  ('playmate', 'Playmate', 'You have played with many different people in person. You can now share a code to play from far away.', '🎮', '#7b61ff', null, '{remote_play}', null, false, false, 'Played 20 different people by scanning their QR.')
on conflict (slug) do nothing;

-- Everyone who is already an admin or content editor receives the matching badge (already accepted).
insert into public.member_badges (type_id, user_id, serial, status, accepted_at)
select (select id from public.badge_types where slug = case p.role when 'admin' then 'admin' else 'helper' end), p.id,
       (row_number() over (partition by p.role order by p.id))::integer + coalesce((select max(serial) from public.member_badges m2 where m2.type_id = (select id from public.badge_types where slug = case p.role when 'admin' then 'admin' else 'helper' end)), 0),
       'active', now()
from public.profiles p
where p.role in ('admin', 'editor')
  and not exists (select 1 from public.member_badges m join public.badge_types t on t.id = m.type_id where m.user_id = p.id and t.slug in ('admin', 'helper'));

notify pgrst, 'reload schema';
