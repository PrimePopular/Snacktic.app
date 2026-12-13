-- Read-only (part 1) and a targeted clean-up (part 2). Run by hand in the Supabase SQL editor, AFTER update 076 is live on your phone.

-- PART 1. Accounts holding exactly the same saved progress for the same game. Real students never match each other exactly,
-- so every group of two or more is a copy. The original is the account that really played it, usually the one you know.
select gp.game_id,
       count(*) as accounts,
       string_agg(p.username || ' (' || to_char(gp.updated_at, 'DD Mon HH24:MI') || ')', ', ' order by gp.updated_at) as who_and_when
  from public.game_progress gp
  join public.profiles p on p.id = gp.user_id
 group by gp.game_id, md5(gp.data::text)
having count(*) > 1
 order by max(gp.updated_at) desc;

-- PART 2. Remove the copies. Put in the usernames of the accounts that are copies, NOT the original (do not list Prime).
-- This only removes rows saved today (12 Dec 2026) or later, so older genuine progress of those accounts stays.
-- Their points and history are not touched; those games restart from the beginning.
-- Delete the "--" in front of the statement to run it.
-- delete from public.game_progress
--  where user_id in (select id from public.profiles where username in ('PrimeOne', 'soulnight13x_f791'))
--    and updated_at >= '2026-12-12';
