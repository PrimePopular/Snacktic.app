-- 059: Every gallery game gets its own badge (name, symbol, colour). Earned badges show on the student's profile.
-- Safe to run more than once.

alter table public.gallery_games add column if not exists badge_emoji text not null default '🏅' check (char_length(badge_emoji) between 1 and 8);
alter table public.gallery_games add column if not exists badge_color text not null default '#f28c28' check (badge_color ~ '^#[0-9a-fA-F]{6}$');

drop function if exists public.admin_gallery_save(text, text, text, text, integer, text, integer, text, boolean);

create or replace function public.admin_gallery_save(p_id text, p_title text, p_summary text, p_file text, p_levels integer, p_difficulty text, p_points integer, p_badge text, p_active boolean, p_badge_emoji text default '🏅', p_badge_color text default '#f28c28')
returns void language plpgsql security definer set search_path = public
as $$
begin
  if not coalesce(public.is_owner(), false) then raise exception 'Owner only'; end if;
  insert into public.gallery_games (id, title, summary, file, levels, difficulty, completion_points, badge_name, active, badge_emoji, badge_color)
    values (p_id, btrim(p_title), coalesce(p_summary, ''), p_file, p_levels, p_difficulty, p_points, coalesce(p_badge, ''), coalesce(p_active, true), coalesce(nullif(p_badge_emoji, ''), '🏅'), coalesce(nullif(p_badge_color, ''), '#f28c28'))
  on conflict (id) do update set title = excluded.title, summary = excluded.summary, file = excluded.file, levels = excluded.levels,
    difficulty = excluded.difficulty, completion_points = excluded.completion_points, badge_name = excluded.badge_name, active = excluded.active,
    badge_emoji = excluded.badge_emoji, badge_color = excluded.badge_color;
end;
$$;

create or replace function public.admin_gallery_add_test() returns void
language plpgsql security definer set search_path = public
as $$
begin
  if not coalesce(public.is_owner(), false) then raise exception 'Owner only'; end if;
  insert into public.gallery_games (id, title, summary, file, levels, difficulty, completion_points, badge_name, active, badge_emoji, badge_color)
    values ('gallery-test', 'Cookie Taps (test game)', 'Tap the cookie. 10 quick levels. Made for testing badges.', 'gallery-test.html', 10, 'easy', 5, 'Test Champion', true, '🍪', '#c0742f')
  on conflict (id) do update set active = true, badge_emoji = '🍪', badge_color = '#c0742f';
end;
$$;

-- The badges a student has earned (still listed even if the game is later switched off).
create or replace function public.my_badges()
returns table (game_id text, game_title text, badge_name text, badge_emoji text, badge_color text, earned_at timestamptz)
language sql security definer set search_path = public stable
as $$
  select g.id, g.title, g.badge_name, g.badge_emoji, g.badge_color, p.completed_at
  from public.gallery_progress p join public.gallery_games g on g.id = p.game_id
  where p.user_id = auth.uid() and p.completed_at is not null and g.badge_name <> ''
  order by p.completed_at desc;
$$;

revoke all on function public.admin_gallery_save(text, text, text, text, integer, text, integer, text, boolean, text, text), public.my_badges() from public, anon;
grant execute on function public.admin_gallery_save(text, text, text, text, integer, text, integer, text, boolean, text, text), public.my_badges() to authenticated;
revoke all on function public.admin_gallery_add_test() from public, anon;
grant execute on function public.admin_gallery_add_test() to authenticated;

notify pgrst, 'reload schema';
