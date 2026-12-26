-- 088: connections. There is no friend list and no "add friend" button. Two people are connected when they have done something together:
--   * they played a Play Together match against each other, or
--   * one shared an event link and the other tapped "I'm going" on it.
-- Connections decide "friends going" on events. Run after 087. Safe to run twice.

create table if not exists public.event_links (
  ref uuid not null references public.profiles (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  event_id uuid not null references public.events (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (ref, user_id, event_id)
);
alter table public.event_links enable row level security;
revoke all on public.event_links from anon, authenticated;

-- Everyone this person is connected to (internal).
create or replace function public.connected_ids(p_user uuid) returns setof uuid
language sql stable security definer set search_path = public
as $$
  select case when m.host_id = p_user then m.guest_id else m.host_id end
    from public.duo_matches m
   where (m.host_id = p_user or m.guest_id = p_user) and m.guest_id is not null and m.status <> 'waiting'
  union
  select case when l.ref = p_user then l.user_id else l.ref end
    from public.event_links l where l.ref = p_user or l.user_id = p_user;
$$;
revoke all on function public.connected_ids(uuid) from public, anon, authenticated;

drop function if exists public.event_set_going(uuid, boolean);
create or replace function public.event_set_going(p_event uuid, p_going boolean, p_ref uuid default null)
returns boolean
language plpgsql security definer set search_path = public
as $$
declare uid uuid := auth.uid();
begin
  if uid is null then raise exception 'Sign in first'; end if;
  if p_going then
    if not exists (select 1 from public.events e where e.id = p_event and e.published) then raise exception 'Event not found'; end if;
    insert into public.event_going (event_id, user_id) values (p_event, uid) on conflict do nothing;
    if p_ref is not null and p_ref <> uid and exists (select 1 from public.profiles where id = p_ref) then
      insert into public.event_links (ref, user_id, event_id) values (p_ref, uid, p_event) on conflict do nothing;
    end if;
  else
    delete from public.event_going where event_id = p_event and user_id = uid;
  end if;
  return p_going;
end $$;
revoke all on function public.event_set_going(uuid, boolean, uuid) from public, anon;
grant execute on function public.event_set_going(uuid, boolean, uuid) to authenticated;

drop function if exists public.event_going_info(uuid[]);
create or replace function public.event_going_info(p_ids uuid[])
returns table (event_id uuid, going_count integer, i_going boolean, names text[], friends text[])
language plpgsql stable security definer set search_path = public
as $$
declare uid uuid := auth.uid();
begin
  return query
    select i.id,
           (select count(*)::integer from public.event_going g where g.event_id = i.id),
           (uid is not null and exists (select 1 from public.event_going g where g.event_id = i.id and g.user_id = uid)),
           coalesce((select array_agg(x.username) from (
              select pr.username from public.event_going g join public.profiles pr on pr.id = g.user_id
              where g.event_id = i.id and pr.role <> 'owner' and (uid is null or g.user_id <> uid)
              order by g.created_at desc limit 3) x), '{}'::text[]),
           case when uid is null then '{}'::text[] else coalesce((select array_agg(x.username) from (
              select pr.username from public.event_going g join public.profiles pr on pr.id = g.user_id
              where g.event_id = i.id and pr.role <> 'owner' and g.user_id in (select public.connected_ids(uid))
              order by g.created_at desc limit 3) x), '{}'::text[]) end
    from unnest(coalesce(p_ids, '{}'::uuid[])) as i(id);
end $$;
grant execute on function public.event_going_info(uuid[]) to anon, authenticated;
notify pgrst, 'reload schema';
