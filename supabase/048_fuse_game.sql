-- ============================================================================
-- Update 048: the game Fuse (slot 4). Points rules, prices for its extras. Run once, after 047. Safe to run again.
-- Nothing already set is overwritten: if you change a number in Admin, running this again keeps your number.
--
-- HOW FUSE PAYS (change any of this in Admin, Game points and Game challenges):
--
--  Daily Challenge (one free try a day, retries as for the other games)
--    * Target score: 3,000. Under it, no points (the try is still used up).
--    * At or over the target: 0.003 points for every score point, so 3,000 pays 9, 10,000 pays 30, 19,000 pays 57.
--    * Most one student can earn from it in a day: 60. Highest believable score: 25,000
--      (a perfect robot player, using all 50 moves, scored about 19,600).
--
--  Classic (levels, hearts, boosters)
--    * Score milestones, each paid ONCE per student, ever: 3,000 pays 5, 8,000 pays 10, 20,000 pays 20, 50,000 pays 30.
--    * So the total from Classic is 65 and cannot be farmed.
--
--  Extras the game asks the app for: +3 moves costs 40 Crumb Points and a Bomb costs 30 (or watch an ad). A heart is ad only.
-- ============================================================================

insert into public.game_rules (game_id, mode, mode_label, is_daily_challenge, title, active, award_type, daily_first_award, replay_award,
  points_per_score, max_round_award, replay_percent, min_score, daily_cap, max_score, min_duration_ms, max_duration_ms, retry_cost)
values
  ('fuse', 'classic', 'Classic', false, 'Fuse', true, 'milestones', 0, 0, 0, 0, 100, 0, 1000, 300000, 0, 7200000, 0),
  ('fuse', 'daily', 'Daily Challenge', true, 'Fuse', true, 'by_score', 0, 0, 0.003, 60, 100, 3000, 60, 25000, 8000, 900000, 30)
on conflict (game_id, mode) do nothing;

insert into public.game_milestones (game_id, mode, score, points) values
  ('fuse', 'classic', 3000, 5),
  ('fuse', 'classic', 8000, 10),
  ('fuse', 'classic', 20000, 20),
  ('fuse', 'classic', 50000, 30)
on conflict (game_id, mode, score) do nothing;

insert into public.game_items (game_id, item, label, qty, price) values
  ('fuse', 'moves', '+3 moves', 1, 40),
  ('fuse', 'bombs', '1 Bomb', 1, 30)
on conflict (game_id, item) do nothing;
