-- 049: Fuse Classic score now stacks up across sessions (a running total), so the ceiling the server accepts must be higher.
-- Safe to run more than once. Change the number later in Admin -> Game points if you wish.
update public.game_rules
   set max_score = 2000000
 where game_id = 'fuse' and mode = 'classic' and max_score < 2000000;
