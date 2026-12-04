-- Update 035: Crumb Points for finishing parts of the app tour.
-- Run once in the Supabase SQL Editor, after 036. Safe to run again.
-- Each part of the tour pays points once per account (1 point each by default, set in Admin, Points and limits). A visitor who
-- does the tour before signing up has the points saved on their phone and collected as soon as they sign up.

alter table public.reward_settings add column if not exists tour_step_points integer not null default 1 check (tour_step_points between 0 and 20);

alter table public.points_transactions drop constraint if exists points_transactions_kind_check;
alter table public.points_transactions add constraint points_transactions_kind_check check (kind in
  ('game_award', 'campaign_award', 'gift_sent', 'gift_received', 'redemption', 'admin_adjustment', 'ad_view', 'game_retry', 'game_purchase',
   'game_speed', 'treasure', 'signup_bonus', 'daily_login', 'event_view', 'tour'));

create table if not exists public.tour_rewards (
  user_id uuid not null references public.profiles (id) on delete cascade,
  step_id text not null,
  created_at timestamptz not null default now(),
  primary key (user_id, step_id)
);
alter table public.tour_rewards enable row level security;   -- written only by claim_tour_steps

-- p_steps: the tour parts the person finished. Each valid part is paid once, ever. Returns the points paid.
create or replace function public.claim_tour_steps(p_steps text[])
returns integer
language plpgsql security definer set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  -- Keep in step with src/features/onboarding/tourSteps.ts
  v_valid constant text[] := array['hello', 'tabs', 'tap-games', 'games', 'tap-rewards', 'rewards', 'tap-discover', 'discover', 'events', 'extras', 'join'];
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
