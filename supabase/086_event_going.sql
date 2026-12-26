-- 086: "I'm going" for events. Going puts the event on your profile under "Going", so friends can see where you will be.
-- Run after 085. Safe to run twice.
--  * event_going: one row per person and event. Nobody reads or writes the table directly; the functions below do.
--  * event_set_going(event, going): signed-in students only.
--  * event_going_info(ids): for each event, how many are going, whether you are, and up to 3 names. The owner is never named.
--  * event_going_for(user): the events a person is going to, as event rows (published, not over for more than a day).

create table if not exists public.event_going (
  event_id uuid not null references public.events (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (event_id, user_id)
);
create index if not exists event_going_user_idx on public.event_going (user_id, created_at desc);
alter table public.event_going enable row level security;
revoke all on public.event_going from anon, authenticated;

create or replace function public.event_set_going(p_event uuid, p_going boolean)
returns boolean
language plpgsql security definer set search_path = public
as $$
declare uid uuid := auth.uid();
begin
  if uid is null then raise exception 'Sign in first'; end if;
  if p_going then
    if not exists (select 1 from public.events e where e.id = p_event and e.published) then raise exception 'Event not found'; end if;
    insert into public.event_going (event_id, user_id) values (p_event, uid) on conflict do nothing;
  else
    delete from public.event_going where event_id = p_event and user_id = uid;
  end if;
  return p_going;
end $$;

create or replace function public.event_going_info(p_ids uuid[])
returns table (event_id uuid, going_count integer, i_going boolean, names text[])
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
              order by g.created_at desc limit 3) x), '{}'::text[])
    from unnest(coalesce(p_ids, '{}'::uuid[])) as i(id);
end $$;

create or replace function public.event_going_for(p_user uuid)
returns setof jsonb
language sql stable security definer set search_path = public
as $$
  select to_jsonb(e) from public.event_going g join public.events e on e.id = g.event_id
  where g.user_id = p_user and e.published and e.expires_at > now() - interval '1 day'
    and not exists (select 1 from public.profiles o where o.id = p_user and o.role = 'owner' and auth.uid() is distinct from p_user)
  order by e.starts_at;
$$;

revoke all on function public.event_set_going(uuid, boolean) from public, anon;
grant execute on function public.event_set_going(uuid, boolean) to authenticated;
grant execute on function public.event_going_info(uuid[]) to anon, authenticated;
grant execute on function public.event_going_for(uuid) to anon, authenticated;
notify pgrst, 'reload schema';
