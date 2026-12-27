-- 091: badges v2. Run after 090. Safe to run twice.
--  * Event Creator now needs the team's approval (100 approved events -> request -> an admin says yes).
--  * Any badge (earned, special or gallery) can be hidden from other people's view of your profile.
--  * One function gives the badges anyone may see on a profile. Admin / Helper badges are never shown. The owner shows none.

create table if not exists public.event_creator_requests (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  approved_events integer not null default 0,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  created_at timestamptz not null default now(),
  decided_at timestamptz
);
alter table public.event_creator_requests enable row level security;
revoke all on public.event_creator_requests from anon, authenticated;

create table if not exists public.badge_hides (
  user_id uuid not null references public.profiles (id) on delete cascade,
  kind text not null check (kind in ('earned', 'special', 'gallery')),
  ref text not null,
  primary key (user_id, kind, ref)
);
alter table public.badge_hides enable row level security;
revoke all on public.badge_hides from anon, authenticated;

-- Called when My events opens. Admins cannot earn this one (they do the approving). At 100 approved events a request goes to the team.
create or replace function public.earn_event_creator() returns boolean
language plpgsql security definer set search_path = public
as $$
declare uid uuid := auth.uid(); n integer;
begin
  if uid is null then return false; end if;
  if coalesce(public.is_admin(), false) then return false; end if;
  if exists (select 1 from public.earned_badges where user_id = uid and slug = 'event-creator') then return false; end if;
  select count(*) into n from public.event_submissions where user_id = uid and status = 'approved';
  if n < 100 then return false; end if;
  insert into public.event_creator_requests (user_id, approved_events) values (uid, n)
    on conflict (user_id) do update set approved_events = excluded.approved_events where public.event_creator_requests.status = 'pending';
  return false;
end $$;

create or replace function public.admin_event_creator_requests() returns jsonb
language plpgsql stable security definer set search_path = public
as $$
begin
  if not coalesce(public.is_admin(), false) then raise exception 'Admins only'; end if;
  return (select coalesce(jsonb_agg(jsonb_build_object('userId', r.user_id, 'username', p.username, 'events', r.approved_events, 'at', r.created_at) order by r.created_at), '[]'::jsonb)
          from public.event_creator_requests r join public.profiles p on p.id = r.user_id where r.status = 'pending');
end $$;

create or replace function public.admin_decide_event_creator(p_user uuid, p_ok boolean) returns void
language plpgsql security definer set search_path = public
as $$
begin
  if not coalesce(public.is_admin(), false) then raise exception 'Admins only'; end if;
  update public.event_creator_requests set status = case when p_ok then 'approved' else 'rejected' end, decided_at = now() where user_id = p_user and status = 'pending';
  if p_ok then perform public.earn_badge(p_user, 'event-creator'); end if;
end $$;

create or replace function public.set_badge_hidden(p_kind text, p_ref text, p_hidden boolean) returns void
language plpgsql security definer set search_path = public
as $$
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  if p_kind not in ('earned', 'special', 'gallery') then raise exception 'Unknown badge'; end if;
  if p_hidden then insert into public.badge_hides (user_id, kind, ref) values (auth.uid(), p_kind, p_ref) on conflict do nothing;
  else delete from public.badge_hides where user_id = auth.uid() and kind = p_kind and ref = p_ref; end if;
end $$;

create or replace function public.my_badge_hides() returns text[]
language sql stable security definer set search_path = public
as $$ select coalesce(array_agg(kind || ':' || ref), '{}') from public.badge_hides where user_id = auth.uid(); $$;

-- Badges anyone may see on a profile.
create or replace function public.public_badges_of(p_user uuid) returns jsonb
language sql stable security definer set search_path = public
as $$
  select coalesce(jsonb_agg(x.j order by x.at), '[]'::jsonb) from (
    select e.earned_at as at, jsonb_build_object('kind', 'earned', 'ref', e.slug) as j
      from public.earned_badges e
      where e.user_id = p_user and not e.hidden
        and not exists (select 1 from public.badge_hides h where h.user_id = p_user and h.kind = 'earned' and h.ref = e.slug)
    union all
    select m.accepted_at, jsonb_build_object('kind', 'special', 'ref', t.slug, 'name', t.name, 'emoji', t.emoji, 'color', t.color)
      from public.member_badges m join public.badge_types t on t.id = m.type_id
      where m.user_id = p_user and m.status = 'active' and t.grants_role is null
        and not exists (select 1 from public.badge_hides h where h.user_id = p_user and h.kind = 'special' and h.ref = t.slug)
    union all
    select gp.completed_at, jsonb_build_object('kind', 'gallery', 'ref', g.id, 'name', g.badge_name, 'emoji', g.badge_emoji, 'color', g.badge_color)
      from public.gallery_progress gp join public.gallery_games g on g.id = gp.game_id
      where gp.user_id = p_user and gp.badge_serial is not null
        and not exists (select 1 from public.badge_hides h where h.user_id = p_user and h.kind = 'gallery' and h.ref = g.id)
  ) x
  where not exists (select 1 from public.profiles o where o.id = p_user and o.role = 'owner');
$$;

revoke all on function public.admin_event_creator_requests(), public.admin_decide_event_creator(uuid, boolean), public.set_badge_hidden(text, text, boolean), public.my_badge_hides() from public, anon;
grant execute on function public.admin_event_creator_requests(), public.admin_decide_event_creator(uuid, boolean), public.set_badge_hidden(text, text, boolean), public.my_badge_hides() to authenticated;
grant execute on function public.public_badges_of(uuid) to anon, authenticated;
notify pgrst, 'reload schema';
