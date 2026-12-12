-- 051: (1) Fuse pays about half as many Crumb Points. (2) The new "Campus News" part of the tour can be paid.
-- Safe to run more than once. The Fuse numbers only change if they still have the values update 048 set, so anything you
-- already changed in Admin -> Game points is left alone.

-- Fuse Daily Challenge: 0.0015 points per score point (was 0.003), at most 30 points a round and a day (was 60).
update public.game_rules
   set points_per_score = 0.0015, max_round_award = 30, daily_cap = 30
 where game_id = 'fuse' and mode = 'daily' and points_per_score = 0.003 and max_round_award = 60 and daily_cap = 60;

-- Fuse Classic bonuses, each paid once ever: 3 / 6 / 12 / 20 (was 5 / 10 / 20 / 30). Total 41 instead of 65.
update public.game_milestones set points = 3  where game_id = 'fuse' and mode = 'classic' and score = 3000  and points = 5;
update public.game_milestones set points = 6  where game_id = 'fuse' and mode = 'classic' and score = 8000  and points = 10;
update public.game_milestones set points = 12 where game_id = 'fuse' and mode = 'classic' and score = 20000 and points = 20;
update public.game_milestones set points = 20 where game_id = 'fuse' and mode = 'classic' and score = 50000 and points = 30;

-- Tour: add the new 'news' part to the list of parts that can pay.
create or replace function public.claim_tour_steps(p_steps text[])
returns integer
language plpgsql security definer set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  -- Keep in step with src/features/onboarding/tourSteps.ts
  v_valid constant text[] := array['hello', 'tabs', 'tap-games', 'games', 'tap-rewards', 'rewards', 'tap-discover', 'discover', 'news', 'events', 'extras', 'join'];
  v_step text;
  v_new integer := 0;
  v_rows integer;
  v_each integer;
begin
  if v_user is null then raise exception 'Sign in to collect tour points'; end if;
  if (select suspended from public.profiles where id = v_user) then raise exception 'Your account is suspended'; end if;
  select coalesce((select tour_step_points from public.reward_settings limit 1), 1) into v_each;
  if v_each <= 0 then return 0; end if;
  foreach v_step in array (select coalesce(array_agg(distinct s), '{}'::text[]) from unnest(p_steps[1:20]) s where s = any (v_valid)) loop
    insert into public.tour_rewards (user_id, step_id) values (v_user, v_step) on conflict do nothing;
    get diagnostics v_rows = row_count;
    v_new := v_new + v_rows;
  end loop;
  if v_new > 0 then
    insert into public.points_transactions (user_id, amount, kind, note) values (v_user, v_new * v_each, 'tour', 'Finished parts of the Snacktic tour');
  end if;
  return v_new * v_each;
end;
$$;
revoke all on function public.claim_tour_steps(text[]) from public, anon;
grant execute on function public.claim_tour_steps(text[]) to authenticated;
