-- Update 034: a picture for each game.
-- Run once in the Supabase SQL Editor. Safe to run again.
-- The owner or an admin uploads one picture per game (Admin, Game pictures). It shows on the Games page and in the app tour.
create table if not exists public.game_art (
  game_id text primary key check (game_id ~ '^[a-z0-9-]+$'),
  image_path text not null,
  updated_at timestamptz not null default now()
);
alter table public.game_art enable row level security;
drop policy if exists "game art read" on public.game_art;
create policy "game art read" on public.game_art for select to anon, authenticated using (true);
drop policy if exists "game art admin" on public.game_art;
create policy "game art admin" on public.game_art for all to authenticated using (public.is_admin()) with check (public.is_admin());
