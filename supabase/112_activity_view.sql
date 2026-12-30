-- 112: Owner-only activity view. Who comes in, who is playing which game, and exactly where points came from.
-- Only nicknames are returned, never emails.

create or replace function public.admin_points_breakdown(p_hours integer default 24)
returns table (kind text, people bigint, entries bigint, earned bigint, spent bigint)
language plpgsql stable security definer set search_path = public
as $$
begin
  if not coalesce(public.is_owner(), false) then raise exception 'Owner only'; end if;
  return query
    select t.kind::text, count(distinct t.user_id)::bigint, count(*)::bigint,
           coalesce(sum(t.amount) filter (where t.amount > 0), 0)::bigint,
           coalesce(-sum(t.amount) filter (where t.amount < 0), 0)::bigint
    from public.points_transactions t
    where t.created_at > now() - make_interval(hours => greatest(1, least(coalesce(p_hours, 24), 2160)))
    group by t.kind order by 4 desc, 3 desc;
end;
$$;

create or replace function public.admin_recent_points(p_hours integer default 24, p_limit integer default 40, p_offset integer default 0)
returns table (at timestamptz, username text, kind text, amount integer)
language plpgsql stable security definer set search_path = public
as $$
begin
  if not coalesce(public.is_owner(), false) then raise exception 'Owner only'; end if;
  return query
    select t.created_at, coalesce(p.username, 'Someone')::text, t.kind::text, t.amount::integer
    from public.points_transactions t left join public.profiles p on p.id = t.user_id
    where t.created_at > now() - make_interval(hours => greatest(1, least(coalesce(p_hours, 24), 2160)))
    order by t.created_at desc
    limit greatest(1, least(coalesce(p_limit, 40), 100)) offset greatest(0, coalesce(p_offset, 0));
end;
$$;

create or replace function public.admin_recent_plays(p_limit integer default 40, p_offset integer default 0)
returns table (at timestamptz, username text, game_id text, mode text, score integer, points integer)
language plpgsql stable security definer set search_path = public
as $$
begin
  if not coalesce(public.is_owner(), false) then raise exception 'Owner only'; end if;
  return query
    select g.created_at, coalesce(p.username, 'Someone')::text, g.game_id::text, g.mode::text, g.score::integer, g.points_awarded::integer
    from public.game_plays g left join public.profiles p on p.id = g.user_id
    order by g.created_at desc
    limit greatest(1, least(coalesce(p_limit, 40), 100)) offset greatest(0, coalesce(p_offset, 0));
end;
$$;

-- One row per student: when they were last around, how long they spent in the period, how many days, how many games.
create or replace function public.admin_people_activity(p_days integer default 7)
returns table (username text, joined_at timestamptz, last_at timestamptz, minutes bigint, days_active bigint, plays bigint)
language plpgsql stable security definer set search_path = public
as $$
declare v_days integer := greatest(1, least(coalesce(p_days, 7), 90));
begin
  if not coalesce(public.is_owner(), false) then raise exception 'Owner only'; end if;
  return query
    select p.username::text, p.created_at,
      greatest(
        (select max(t.created_at) from public.points_transactions t where t.user_id = p.id),
        (select max(g.created_at) from public.game_plays g where g.user_id = p.id),
        (select max(u.day)::timestamptz from public.daily_usage u where u.user_id = p.id)),
      coalesce((select sum(u.seconds) from public.daily_usage u where u.user_id = p.id and u.day > current_date - v_days), 0)::bigint / 60,
      (select count(*) from public.daily_usage u where u.user_id = p.id and u.day > current_date - v_days and u.seconds > 0)::bigint,
      (select count(*) from public.game_plays g where g.user_id = p.id and g.created_at > now() - make_interval(days => v_days))::bigint
    from public.profiles p
    order by 3 desc nulls last;
end;
$$;

revoke all on function public.admin_points_breakdown(integer), public.admin_recent_points(integer, integer, integer),
  public.admin_recent_plays(integer, integer), public.admin_people_activity(integer) from public, anon;
grant execute on function public.admin_points_breakdown(integer), public.admin_recent_points(integer, integer, integer),
  public.admin_recent_plays(integer, integer), public.admin_people_activity(integer) to authenticated;
notify pgrst, 'reload schema';
