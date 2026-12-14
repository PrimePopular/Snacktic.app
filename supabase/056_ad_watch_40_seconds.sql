-- 056: watching an ad to retry now takes 40 seconds (the app counts them while the ad is on screen; the server insists on at least 39).
-- Safe to run more than once.

create or replace function public.start_game_attempt(p_game_id text, p_mode text, p_gate uuid default null)
returns table (attempt_id uuid, cost integer)
language plpgsql security definer set search_path = public
as $$
#variable_conflict use_column
declare
  v_user uuid := auth.uid();
  v_rule public.game_rules%rowtype;
  v_tz text;
  v_start timestamptz;
  v_count integer;
  v_cost integer;
  v_balance integer;
  v_open uuid;
  v_id uuid;
  v_owner boolean := public.is_owner();
begin
  if v_user is null then raise exception 'Sign in to earn points'; end if;
  if (select suspended from public.profiles where id = v_user) then raise exception 'Your account is suspended'; end if;
  select * into v_rule from public.game_rules where game_id = p_game_id and mode = p_mode and active and is_daily_challenge;
  if not found then raise exception 'That game has no daily challenge right now'; end if;

  perform 1 from public.profiles where id = v_user for update;

  select a.id into v_open from public.game_attempts a
    where a.user_id = v_user and a.game_id = p_game_id and a.mode = p_mode and not a.used and a.started_at > now() - interval '10 minutes'
    order by a.started_at desc limit 1;
  if v_open is not null then
    return query select v_open, 0;
    return;
  end if;

  select coalesce((select value from public.app_settings where key = 'timezone'), 'UTC') into v_tz;
  v_start := date_trunc('day', now() at time zone v_tz) at time zone v_tz;
  select count(*) into v_count from public.game_attempts a
    where a.user_id = v_user and a.game_id = p_game_id and a.mode = p_mode and a.started_at >= v_start;
  if not v_owner and v_count >= 1 + v_rule.max_retries then raise exception 'No retries left today'; end if;

  if v_count = 0 or v_owner then
    v_cost := 0; -- the first try of the day is free, and the owner can always retry free
  elsif p_gate is not null then
    update public.ad_gates g set used = true
      where g.id = p_gate and g.user_id = v_user and g.game_id = p_game_id and g.mode = p_mode and not g.used
        and g.started_at <= now() - interval '39 seconds' and g.started_at > now() - interval '15 minutes';
    if not found then raise exception 'Watch the whole ad first'; end if;
    v_cost := 0;
  else
    v_cost := v_rule.retry_cost;
  end if;

  if v_cost > 0 then
    select coalesce(sum(t.amount), 0) into v_balance from public.points_transactions t where t.user_id = v_user;
    if v_balance < v_cost then raise exception 'Not enough Crumb Points to try again'; end if;
  end if;

  insert into public.game_attempts (user_id, game_id, mode, cost) values (v_user, p_game_id, p_mode, v_cost) returning id into v_id;
  if v_cost > 0 then
    insert into public.points_transactions (user_id, amount, kind, note)
      values (v_user, -v_cost, 'game_retry', 'Retry: ' || v_rule.title);
  end if;
  return query select v_id, v_cost;
end;
$$;
revoke all on function public.start_game_attempt(text, text, uuid) from public, anon;
grant execute on function public.start_game_attempt(text, text, uuid) to authenticated;
