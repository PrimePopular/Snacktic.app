-- 069: the owner's own account can be hidden. A hidden account never appears in lists other people can see
-- (the team list for admins, the Find a Friend leaderboard). Emails are never shown to anyone but the owner except on order details
-- an admin needs to deliver, so use a normal (front) account for anything you order.
-- Also: admins and content editors can see who else is an admin (never the hidden owner). Safe to run more than once. Run after 068.
alter table public.profiles add column if not exists hidden boolean not null default false;
update public.profiles set hidden = true where role = 'owner';

create or replace function public.admin_team_public() returns jsonb
language plpgsql stable security definer set search_path = public
as $$
begin
  if not (coalesce(public.is_admin(), false) or coalesce(public.is_editor(), false) or coalesce(public.is_owner(), false)) then raise exception 'Team only'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('username', p.username, 'role', p.role,
    'since', (select min(coalesce(m.accepted_at, m.granted_at)) from public.member_badges m join public.badge_types t on t.id = m.type_id
              where m.user_id = p.id and t.grants_role is not null and m.status = 'active')) order by p.role, p.username)
    from public.profiles p where p.role in ('admin', 'editor', 'owner') and not p.hidden), '[]'::jsonb);
end;
$$;
revoke all on function public.admin_team_public() from public, anon;
grant execute on function public.admin_team_public() to authenticated;

drop function if exists public.find_friend_leaderboard(uuid);
create or replace function public.find_friend_leaderboard(p_campaign uuid)
returns table (place bigint, player_name text, found_count bigint, fp_total bigint)
language plpgsql security definer set search_path = public
as $$
#variable_conflict use_column
begin
  if auth.uid() is null then raise exception 'Sign in to see the leaderboard'; end if;
  if p_campaign is distinct from public.live_find_friend_id() and not public.is_owner() then
    raise exception 'That event is over';
  end if;
  return query
    select row_number() over (order by sum(l.amount) desc, min(l.created_at) asc), p.username::text,
           (select count(*) from public.find_friend_referrals f where f.campaign_id = p_campaign and f.referrer_id = p.id),
           sum(l.amount)::bigint
    from public.fp_ledger l
    join public.profiles p on p.id = l.user_id
    where l.campaign_id = p_campaign and l.kind in ('scan', 'reversal') and not p.hidden
    group by p.id, p.username
    having sum(l.amount) > 0
    order by 1
    limit 20;
end;
$$;
revoke all on function public.find_friend_leaderboard(uuid) from public, anon;
grant execute on function public.find_friend_leaderboard(uuid) to authenticated;
notify pgrst, 'reload schema';
