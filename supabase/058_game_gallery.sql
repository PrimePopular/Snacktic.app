-- 058: Game gallery. Games with levels. Finish every level once and the student gets points and a badge.
-- Levels are confirmed by the server (in order, not too fast). The owner can add, switch off or remove a game in seconds.
-- Safe to run more than once.

alter table public.points_transactions drop constraint if exists points_transactions_kind_check;
alter table public.points_transactions add constraint points_transactions_kind_check check (kind in
  ('game_award', 'campaign_award', 'gift_sent', 'gift_received', 'redemption', 'admin_adjustment', 'ad_view', 'game_retry', 'game_purchase',
   'game_speed', 'treasure', 'signup_bonus', 'daily_login', 'event_view', 'tour', 'reversal', 'referral', 'gallery'));

create table if not exists public.gallery_games (
  id text primary key check (id ~ '^[a-z0-9-]{2,40}$'),
  title text not null check (char_length(title) between 1 and 60),
  summary text not null default '' check (char_length(summary) <= 200),
  file text not null check (file ~ '^[a-z0-9-]{2,40}\.html$'),   -- a page inside public/games/
  levels integer not null check (levels between 1 and 500),
  difficulty text not null default 'easy' check (difficulty in ('easy', 'medium', 'hard')),
  completion_points integer not null default 5 check (completion_points between 0 and 200),
  badge_name text not null default '' check (char_length(badge_name) <= 40),
  active boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists public.gallery_progress (
  user_id uuid not null,
  game_id text not null references public.gallery_games(id) on delete cascade,
  level_reached integer not null default 0,
  last_level_at timestamptz,
  completed_at timestamptz,
  points_awarded integer not null default 0,
  primary key (user_id, game_id)
);

alter table public.gallery_games enable row level security;
alter table public.gallery_progress enable row level security;
revoke all on public.gallery_games, public.gallery_progress from public, anon, authenticated;
grant select on public.gallery_games, public.gallery_progress to authenticated;

drop policy if exists gallery_games_read on public.gallery_games;
create policy gallery_games_read on public.gallery_games for select to authenticated
  using (active or coalesce(public.is_admin(), false));
drop policy if exists gallery_progress_read on public.gallery_progress;
create policy gallery_progress_read on public.gallery_progress for select to authenticated
  using (user_id = auth.uid() or coalesce(public.is_admin(), false));

-- The game page tells the app "level N is done". The server checks it and remembers the furthest level.
create or replace function public.gallery_report_level(p_game text, p_level integer)
returns table (level_reached integer, completed boolean, points integer, badge text)
language plpgsql security definer set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  g public.gallery_games%rowtype;
  p public.gallery_progress%rowtype;
  v_points integer := 0;
begin
  if v_user is null then raise exception 'Sign in to save your progress'; end if;
  if (select suspended from public.profiles where id = v_user) then raise exception 'Your account is suspended'; end if;
  select * into g from public.gallery_games where id = p_game and active;
  if not found then raise exception 'That game is not available'; end if;
  if p_level is null or p_level < 1 or p_level > g.levels then raise exception 'Unknown level'; end if;

  insert into public.gallery_progress (user_id, game_id) values (v_user, p_game) on conflict do nothing;
  select * into p from public.gallery_progress where user_id = v_user and game_id = p_game for update;

  if p_level <= p.level_reached then
    return query select p.level_reached, p.completed_at is not null, 0, case when p.completed_at is not null then g.badge_name else ''::text end;
    return;
  end if;
  if p_level > p.level_reached + 1 then raise exception 'Finish the earlier levels first'; end if;
  if p.last_level_at is not null and p.last_level_at > now() - interval '2 seconds' then raise exception 'Too fast. Take a breath and try again'; end if;

  update public.gallery_progress set level_reached = p_level, last_level_at = now() where user_id = v_user and game_id = p_game;

  if p_level = g.levels and p.completed_at is null then
    v_points := g.completion_points;
    update public.gallery_progress set completed_at = now(), points_awarded = v_points where user_id = v_user and game_id = p_game;
    if v_points > 0 then
      insert into public.points_transactions (user_id, amount, kind, note) values (v_user, v_points, 'gallery', 'Finished ' || g.title);
    end if;
    return query select p_level, true, v_points, g.badge_name;
  else
    return query select p_level, false, 0, ''::text;
  end if;
end;
$$;

-- Owner tools -------------------------------------------------------------------------------------------------------

create or replace function public.admin_gallery_save(p_id text, p_title text, p_summary text, p_file text, p_levels integer, p_difficulty text, p_points integer, p_badge text, p_active boolean)
returns void language plpgsql security definer set search_path = public
as $$
begin
  if not coalesce(public.is_owner(), false) then raise exception 'Owner only'; end if;
  insert into public.gallery_games (id, title, summary, file, levels, difficulty, completion_points, badge_name, active)
    values (p_id, btrim(p_title), coalesce(p_summary, ''), p_file, p_levels, p_difficulty, p_points, coalesce(p_badge, ''), coalesce(p_active, true))
  on conflict (id) do update set title = excluded.title, summary = excluded.summary, file = excluded.file, levels = excluded.levels,
    difficulty = excluded.difficulty, completion_points = excluded.completion_points, badge_name = excluded.badge_name, active = excluded.active;
end;
$$;

create or replace function public.admin_gallery_set_active(p_id text, p_active boolean) returns void
language plpgsql security definer set search_path = public
as $$
begin
  if not coalesce(public.is_owner(), false) then raise exception 'Owner only'; end if;
  update public.gallery_games set active = p_active where id = p_id;
end;
$$;

create or replace function public.admin_gallery_delete(p_id text) returns void
language plpgsql security definer set search_path = public
as $$
begin
  if not coalesce(public.is_owner(), false) then raise exception 'Owner only'; end if;
  delete from public.gallery_games where id = p_id;
end;
$$;

-- Clears the owner's own progress on one game, so a badge can be tested again and again.
create or replace function public.admin_gallery_reset_mine(p_id text) returns void
language plpgsql security definer set search_path = public
as $$
begin
  if not coalesce(public.is_owner(), false) then raise exception 'Owner only'; end if;
  delete from public.gallery_progress where user_id = auth.uid() and game_id = p_id;
end;
$$;

-- One tap: adds (or resets) the built-in 10-level test game.
create or replace function public.admin_gallery_add_test() returns void
language plpgsql security definer set search_path = public
as $$
begin
  if not coalesce(public.is_owner(), false) then raise exception 'Owner only'; end if;
  insert into public.gallery_games (id, title, summary, file, levels, difficulty, completion_points, badge_name, active)
    values ('gallery-test', 'Cookie Taps (test game)', 'Tap the cookie. 10 quick levels. Made for testing badges.', 'gallery-test.html', 10, 'easy', 5, 'Test Champion', true)
  on conflict (id) do update set active = true;
end;
$$;

revoke all on function public.gallery_report_level(text, integer), public.admin_gallery_save(text, text, text, text, integer, text, integer, text, boolean),
  public.admin_gallery_set_active(text, boolean), public.admin_gallery_delete(text), public.admin_gallery_reset_mine(text), public.admin_gallery_add_test() from public, anon;
grant execute on function public.gallery_report_level(text, integer), public.admin_gallery_save(text, text, text, text, integer, text, integer, text, boolean),
  public.admin_gallery_set_active(text, boolean), public.admin_gallery_delete(text), public.admin_gallery_reset_mine(text), public.admin_gallery_add_test() to authenticated;

-- Makes the new functions visible to the app right away (fixes "could not find the function in the schema cache").
notify pgrst, 'reload schema';
