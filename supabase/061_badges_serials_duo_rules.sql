-- 061: (1) Badges get a serial number and a private code, and a game can limit how many badges will ever exist.
--      (2) 2-player: codes last 10 minutes; a pair can keep playing after 3 matches a day but earns no more points.
-- Safe to run more than once.

alter table public.gallery_games add column if not exists badge_limit integer check (badge_limit is null or badge_limit between 1 and 1000000);
alter table public.gallery_progress add column if not exists badge_serial integer;
alter table public.gallery_progress add column if not exists badge_code text;
create unique index if not exists gallery_badge_serial_idx on public.gallery_progress (game_id, badge_serial) where badge_serial is not null;

-- Badges that were already earned get numbers in the order they were earned.
with numbered as (
  select user_id, game_id, row_number() over (partition by game_id order by completed_at) as n
  from public.gallery_progress p
  where completed_at is not null and badge_serial is null
    and exists (select 1 from public.gallery_games g where g.id = p.game_id and g.badge_name <> '')
)
update public.gallery_progress p set badge_serial = n.n + coalesce((select max(badge_serial) from public.gallery_progress q where q.game_id = p.game_id), 0) - 0,
  badge_code = upper(substr(md5(random()::text || p.user_id::text), 1, 8))
from numbered n where p.user_id = n.user_id and p.game_id = n.game_id and p.badge_serial is null;

drop function if exists public.gallery_report_level(text, integer);
create or replace function public.gallery_report_level(p_game text, p_level integer)
returns table (level_reached integer, completed boolean, points integer, badge text, badge_serial integer)
language plpgsql security definer set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  g public.gallery_games%rowtype;
  p public.gallery_progress%rowtype;
  v_points integer := 0;
  v_serial integer;
begin
  if v_user is null then raise exception 'Sign in to save your progress'; end if;
  if (select suspended from public.profiles where id = v_user) then raise exception 'Your account is suspended'; end if;
  select * into g from public.gallery_games where id = p_game and active;
  if not found then raise exception 'That game is not available'; end if;
  if p_level is null or p_level < 1 or p_level > g.levels then raise exception 'Unknown level'; end if;

  insert into public.gallery_progress (user_id, game_id) values (v_user, p_game) on conflict do nothing;
  select * into p from public.gallery_progress where user_id = v_user and game_id = p_game for update;

  if p_level <= p.level_reached then
    return query select p.level_reached, p.completed_at is not null, 0, ''::text, null::integer;
    return;
  end if;
  if p_level > p.level_reached + 1 then raise exception 'Finish the earlier levels first'; end if;
  if p.last_level_at is not null and p.last_level_at > now() - interval '2 seconds' then raise exception 'Too fast. Take a breath and try again'; end if;

  update public.gallery_progress set level_reached = p_level, last_level_at = now() where user_id = v_user and game_id = p_game;

  if p_level = g.levels and p.completed_at is null then
    v_points := g.completion_points;
    v_serial := null;
    if g.badge_name <> '' then
      -- One at a time per game, so two students can never get the same number or go past the limit.
      perform 1 from public.gallery_games where id = p_game for update;
      select coalesce(max(gp.badge_serial), 0) + 1 into v_serial from public.gallery_progress gp where gp.game_id = p_game;
      if g.badge_limit is not null and v_serial > g.badge_limit then v_serial := null; end if;
    end if;
    update public.gallery_progress set completed_at = now(), points_awarded = v_points, badge_serial = v_serial,
      badge_code = case when v_serial is null then null else upper(substr(md5(random()::text || v_user::text || clock_timestamp()::text), 1, 8)) end
      where user_id = v_user and game_id = p_game;
    if v_points > 0 then
      insert into public.points_transactions (user_id, amount, kind, note) values (v_user, v_points, 'gallery', 'Finished ' || g.title);
    end if;
    return query select p_level, true, v_points, case when v_serial is null then ''::text else g.badge_name end, v_serial;
  else
    return query select p_level, false, 0, ''::text, null::integer;
  end if;
end;
$$;

drop function if exists public.my_badges();
create or replace function public.my_badges()
returns table (game_id text, game_title text, badge_name text, badge_emoji text, badge_color text, earned_at timestamptz, serial integer, code text, badge_limit integer, issued integer)
language sql security definer set search_path = public stable
as $$
  select g.id, g.title, g.badge_name, g.badge_emoji, g.badge_color, p.completed_at, p.badge_serial, p.badge_code, g.badge_limit,
         (select count(*)::integer from public.gallery_progress q where q.game_id = g.id and q.badge_serial is not null)
  from public.gallery_progress p join public.gallery_games g on g.id = p.game_id
  where p.user_id = auth.uid() and p.badge_serial is not null
  order by p.completed_at desc;
$$;

drop function if exists public.admin_gallery_save(text, text, text, text, integer, text, integer, text, boolean, text, text);
create or replace function public.admin_gallery_save(p_id text, p_title text, p_summary text, p_file text, p_levels integer, p_difficulty text, p_points integer, p_badge text, p_active boolean, p_badge_emoji text default '🏅', p_badge_color text default '#f28c28', p_badge_limit integer default null)
returns void language plpgsql security definer set search_path = public
as $$
begin
  if not coalesce(public.is_owner(), false) then raise exception 'Owner only'; end if;
  insert into public.gallery_games (id, title, summary, file, levels, difficulty, completion_points, badge_name, active, badge_emoji, badge_color, badge_limit)
    values (p_id, btrim(p_title), coalesce(p_summary, ''), p_file, p_levels, p_difficulty, p_points, coalesce(p_badge, ''), coalesce(p_active, true), coalesce(nullif(p_badge_emoji, ''), '🏅'), coalesce(nullif(p_badge_color, ''), '#f28c28'), p_badge_limit)
  on conflict (id) do update set title = excluded.title, summary = excluded.summary, file = excluded.file, levels = excluded.levels,
    difficulty = excluded.difficulty, completion_points = excluded.completion_points, badge_name = excluded.badge_name, active = excluded.active,
    badge_emoji = excluded.badge_emoji, badge_color = excluded.badge_color, badge_limit = excluded.badge_limit;
end;
$$;

create or replace function public.admin_gallery_badge_counts() returns table (game_id text, issued integer)
language sql security definer set search_path = public stable
as $$
  select p.game_id, count(*)::integer from public.gallery_progress p
  where p.badge_serial is not null and coalesce(public.is_admin(), false) group by p.game_id;
$$;

revoke all on function public.gallery_report_level(text, integer), public.my_badges(), public.admin_gallery_badge_counts(),
  public.admin_gallery_save(text, text, text, text, integer, text, integer, text, boolean, text, text, integer) from public, anon;
grant execute on function public.gallery_report_level(text, integer), public.my_badges(), public.admin_gallery_badge_counts(),
  public.admin_gallery_save(text, text, text, text, integer, text, integer, text, boolean, text, text, integer) to authenticated;

-- 2-player: join (10-minute codes, no daily pair refusal) -------------------------------------------------------------
create or replace function public.duo_join(p_code text) returns jsonb
language plpgsql security definer set search_path = public
as $$
declare v_user uuid := auth.uid(); m public.duo_matches;
begin
  if v_user is null then raise exception 'Sign in to play'; end if;
  if (select suspended from public.profiles where id = v_user) then raise exception 'Your account is suspended'; end if;
  select * into m from public.duo_matches where code = btrim(p_code) and status = 'waiting' and created_at > now() - interval '10 minutes' for update;
  if not found then raise exception 'That code is not open. Check it, or ask for a new one'; end if;
  if m.host_id = v_user then raise exception 'That is your own match. Share the code with a friend'; end if;
  if exists (select 1 from public.duo_matches where (host_id = v_user or guest_id = v_user) and status = 'playing' and moved_at > now() - interval '10 minutes') then
    raise exception 'You are already in a match';
  end if;
  if exists (select 1 from public.account_devices a join public.account_devices b on a.device_id = b.device_id
             where a.user_id = v_user and b.user_id = m.host_id) then
    raise exception 'You need to play on your own phone, against someone else';
  end if;
  update public.duo_matches set guest_id = v_user, status = 'playing', moved_at = now() where id = m.id returning * into m;
  return public.duo_view(m);
end;
$$;

-- Paying: after the daily number of matches between the same two students, they can still play but earn nothing.
create or replace function public.duo_pay(m public.duo_matches, p_winner uuid, p_forfeit boolean) returns public.duo_matches
language plpgsql security definer set search_path = public
as $$
declare
  v_play integer := public.duo_setting('duo_points_play', 2);
  v_win integer := public.duo_setting('duo_points_win', 5);
  v_cap integer := public.duo_setting('duo_daily_cap', 6);
  v_pair integer := public.duo_setting('duo_pair_daily', 3);
  v_today timestamptz := date_trunc('day', now() at time zone 'Africa/Lagos') at time zone 'Africa/Lagos';
  v_user uuid; v_amount integer; v_earned integer; v_pair_count integer;
begin
  -- Matches between this pair today (this one is already counted as playing).
  select count(*) into v_pair_count from public.duo_matches
    where created_at >= v_today and status in ('playing', 'finished')
      and ((host_id = m.host_id and guest_id = m.guest_id) or (host_id = m.guest_id and guest_id = m.host_id));
  foreach v_user in array array[m.host_id, m.guest_id] loop
    v_amount := case
      when p_winner is not null and p_winner = v_user and not p_forfeit then v_play + v_win
      when p_forfeit and p_winner is not null and p_winner <> v_user then 0
      else v_play end;
    select count(*) into v_earned from public.points_transactions where user_id = v_user and kind = 'duo' and created_at >= v_today;
    if v_earned >= v_cap or v_pair_count > v_pair then v_amount := 0; end if;
    if v_amount > 0 then
      insert into public.points_transactions (user_id, amount, kind, note) values (v_user, v_amount, 'duo', case when p_winner = v_user then 'Won a 2-player match' else 'Played a 2-player match' end);
    end if;
    if v_user = m.host_id then m.points_host := v_amount; else m.points_guest := v_amount; end if;
  end loop;
  return m;
end;
$$;
revoke all on function public.duo_pay(public.duo_matches, uuid, boolean) from public, anon, authenticated;
revoke all on function public.duo_join(text) from public, anon;
grant execute on function public.duo_join(text) to authenticated;

notify pgrst, 'reload schema';
