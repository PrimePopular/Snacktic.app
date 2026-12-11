-- 050: Level log. Every time a signed-in student clears a Classic level for the first time, the game tells the app how it was
-- cleared (none = on their own, booster, ad, both) and how many boards they failed first. The owner reads it in
-- Admin -> Analysis -> Games -> Player analysis. Safe to run more than once.
create table if not exists public.game_level_log (
  user_id uuid not null references auth.users (id) on delete cascade,
  game_id text not null,
  level integer not null check (level between 1 and 1000),
  help text not null check (help in ('none', 'booster', 'ad', 'both')),
  fails integer not null default 0 check (fails between 0 and 1000),
  passed_at timestamptz not null default now(),
  primary key (user_id, game_id, level)
);
create index if not exists game_level_log_game_level on public.game_level_log (game_id, level);
alter table public.game_level_log enable row level security;
-- No direct access: students write through log_level_pass, the owner reads through the admin_ functions below.
revoke all on public.game_level_log from anon, authenticated;

create or replace function public.log_level_pass(p_game text, p_level integer, p_help text, p_fails integer default 0)
returns void
language plpgsql security definer set search_path = public
as $$
begin
  if auth.uid() is null then return; end if;
  if p_game is null or length(p_game) > 40 or p_level is null or p_level < 1 or p_level > 1000 then return; end if;
  if p_help is null or p_help not in ('none', 'booster', 'ad', 'both') then return; end if;
  -- First clear only: a later replay never changes the record.
  insert into public.game_level_log (user_id, game_id, level, help, fails)
  values (auth.uid(), p_game, p_level, p_help, greatest(0, least(coalesce(p_fails, 0), 1000)))
  on conflict (user_id, game_id, level) do nothing;
exception when others then
  return; -- logging must never break a game
end;
$$;
revoke all on function public.log_level_pass(text, integer, text, integer) from public, anon;
grant execute on function public.log_level_pass(text, integer, text, integer) to authenticated;

-- One row per player: how far they are and how they got there.
create or replace function public.admin_player_levels(p_game text, p_search text default null)
returns table (user_id uuid, username text, top_level integer, passed bigint, on_own bigint, with_booster bigint, with_ad bigint, with_both bigint, last_at timestamptz)
language plpgsql stable security definer set search_path = public
as $$
begin
  if not public.is_owner() then raise exception 'Owner only'; end if;
  return query
    select l.user_id, p.username::text, max(l.level)::integer, count(*)::bigint,
           count(*) filter (where l.help = 'none')::bigint, count(*) filter (where l.help = 'booster')::bigint,
           count(*) filter (where l.help = 'ad')::bigint, count(*) filter (where l.help = 'both')::bigint, max(l.passed_at)
    from public.game_level_log l join public.profiles p on p.id = l.user_id
    where l.game_id = p_game and (p_search is null or p_search = '' or p.username ilike '%' || p_search || '%')
    group by l.user_id, p.username
    order by max(l.level) desc, max(l.passed_at) desc
    limit 100;
end;
$$;
revoke all on function public.admin_player_levels(text, text) from public, anon;
grant execute on function public.admin_player_levels(text, text) to authenticated;

-- One player, level by level.
create or replace function public.admin_player_level_detail(p_user uuid, p_game text)
returns table (level integer, help text, fails integer, passed_at timestamptz)
language plpgsql stable security definer set search_path = public
as $$
begin
  if not public.is_owner() then raise exception 'Owner only'; end if;
  return query select l.level, l.help, l.fails, l.passed_at from public.game_level_log l
    where l.user_id = p_user and l.game_id = p_game order by l.level;
end;
$$;
revoke all on function public.admin_player_level_detail(uuid, text) from public, anon;
grant execute on function public.admin_player_level_detail(uuid, text) to authenticated;

-- One row per level: how hard it is (how many needed help, how many boards were failed first).
create or replace function public.admin_level_difficulty(p_game text)
returns table (level integer, players bigint, on_own bigint, with_booster bigint, with_ad bigint, with_both bigint, avg_fails numeric)
language plpgsql stable security definer set search_path = public
as $$
begin
  if not public.is_owner() then raise exception 'Owner only'; end if;
  return query
    select l.level, count(*)::bigint, count(*) filter (where l.help = 'none')::bigint, count(*) filter (where l.help = 'booster')::bigint,
           count(*) filter (where l.help = 'ad')::bigint, count(*) filter (where l.help = 'both')::bigint, round(avg(l.fails), 1)
    from public.game_level_log l where l.game_id = p_game group by l.level order by l.level;
end;
$$;
revoke all on function public.admin_level_difficulty(text) from public, anon;
grant execute on function public.admin_level_difficulty(text) to authenticated;
