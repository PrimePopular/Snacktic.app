-- Optional clean-up, NOT a migration. Run it by hand in the Supabase SQL editor.
-- Before update 075, a phone's game progress could be copied into whichever account signed in next, so some test accounts may
-- now hold a copy of another account's levels and best scores. This clears the saved game progress of the accounts you name.
-- Change the usernames, then run. Their points and history are not touched. The students start those games from level 1.
delete from public.game_progress
 where user_id in (select id from public.profiles where username in ('test_account_1', 'test_account_2'));
-- Also clear their level log (Admin -> Analysis -> Games -> Player analysis), if you ran supabase/050:
delete from public.game_level_log
 where user_id in (select id from public.profiles where username in ('test_account_1', 'test_account_2'));
