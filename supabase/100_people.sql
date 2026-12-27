-- 100: your connections list and people search. Run after 099. Safe to run twice.
-- Nobody sees an email here. The owner, vendors and suspended accounts never show up. Search matches nicknames only.
alter table public.profiles add column if not exists search_hidden boolean not null default false;  -- for the "hide me from search" setting (later)

-- The people you are connected to. Private: it lists only YOUR connections.
create or replace function public.my_connections() returns table (user_id uuid, username text, avatar_url text)
language sql stable security definer set search_path = public as $$
  select p.id, p.username, p.avatar_url
  from public.connected_ids(auth.uid()) c(id)
  join public.profiles p on p.id = c.id
  where auth.uid() is not null and p.id <> auth.uid() and p.role not in ('owner', 'vendor') and not coalesce(p.suspended, false)
  order by lower(p.username)
  limit 300
$$;

-- Find people by nickname. People you are connected to come first. At most 20, at least 2 letters.
create or replace function public.search_people(p_q text) returns table (user_id uuid, username text, avatar_url text, connected boolean)
language plpgsql stable security definer set search_path = public as $$
declare q text := lower(trim(coalesce(p_q, '')));
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  if length(q) < 2 then return; end if;
  q := replace(replace(replace(q, '\', '\\'), '%', '\%'), '_', '\_');
  return query
    select p.id, p.username, p.avatar_url, (p.id in (select c from public.connected_ids(auth.uid()) c)) as connected
    from public.profiles p
    where p.id <> auth.uid() and p.role not in ('owner', 'vendor') and not coalesce(p.suspended, false) and not p.search_hidden
      and lower(p.username) like '%' || q || '%'
    order by (p.id in (select c from public.connected_ids(auth.uid()) c)) desc, (lower(p.username) like q || '%') desc, lower(p.username)
    limit 20;
end $$;

revoke all on function public.my_connections(), public.search_people(text) from public, anon;
grant execute on function public.my_connections(), public.search_people(text) to authenticated;
notify pgrst, 'reload schema';
