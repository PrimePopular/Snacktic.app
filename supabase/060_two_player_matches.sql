-- 060: Two-player matches (Connect 4 first). Two students, each on their own phone and account, play one live match.
-- The server holds the board and checks every move, so nobody can cheat or fake a result.
-- Rules: both must be on different phones; the same two people can play at most 3 matches a day;
-- both earn points for a finished match and the winner earns more. Safe to run more than once.

alter table public.points_transactions drop constraint if exists points_transactions_kind_check;
alter table public.points_transactions add constraint points_transactions_kind_check check (kind in
  ('game_award', 'campaign_award', 'gift_sent', 'gift_received', 'redemption', 'admin_adjustment', 'ad_view', 'game_retry', 'game_purchase',
   'game_speed', 'treasure', 'signup_bonus', 'daily_login', 'event_view', 'tour', 'reversal', 'referral', 'gallery', 'duo'));

create table if not exists public.duo_matches (
  id uuid primary key default gen_random_uuid(),
  game_id text not null default 'connect4' check (game_id in ('connect4')),
  code text not null,
  host_id uuid not null,
  guest_id uuid,
  status text not null default 'waiting' check (status in ('waiting', 'playing', 'finished', 'cancelled')),
  board text not null default '..........................................' check (char_length(board) = 42),
  turn smallint not null default 1 check (turn in (1, 2)),          -- 1 = host, 2 = guest
  winner_id uuid,
  result text check (result in ('win', 'draw', 'forfeit')),
  points_host integer not null default 0,
  points_guest integer not null default 0,
  created_at timestamptz not null default now(),
  moved_at timestamptz not null default now(),
  finished_at timestamptz
);
create index if not exists duo_matches_code_idx on public.duo_matches (code) where status = 'waiting';
create index if not exists duo_matches_players_idx on public.duo_matches (host_id, guest_id, created_at);
alter table public.duo_matches enable row level security;
revoke all on public.duo_matches from public, anon, authenticated;

create or replace function public.duo_setting(p_key text, p_default integer) returns integer
language sql stable security definer set search_path = public
as $$ select coalesce((select nullif(btrim(value), '')::integer from public.app_settings where key = p_key), p_default) $$;

-- What a player may see of a match (only the two players).
create or replace function public.duo_view(m public.duo_matches) returns jsonb
language sql stable security definer set search_path = public
as $$
  select jsonb_build_object(
    'id', m.id, 'game', m.game_id, 'code', case when m.status = 'waiting' then m.code else null end,
    'status', m.status, 'board', m.board, 'turn', m.turn,
    'seat', case when m.host_id = auth.uid() then 1 else 2 end,
    'host', (select username from public.profiles where id = m.host_id),
    'guest', (select username from public.profiles where id = m.guest_id),
    'winnerSeat', case when m.winner_id is null then null when m.winner_id = m.host_id then 1 else 2 end,
    'result', m.result,
    'myPoints', case when m.host_id = auth.uid() then m.points_host else m.points_guest end,
    'secondsSinceMove', extract(epoch from (now() - m.moved_at))::integer
  )
$$;

create or replace function public.duo_create() returns jsonb
language plpgsql security definer set search_path = public
as $$
declare v_user uuid := auth.uid(); v_code text; m public.duo_matches;
begin
  if v_user is null then raise exception 'Sign in to play'; end if;
  if (select suspended from public.profiles where id = v_user) then raise exception 'Your account is suspended'; end if;
  -- Old unfinished matches of mine are closed, so there is only ever one open match.
  update public.duo_matches set status = 'cancelled', finished_at = now()
    where (host_id = v_user or guest_id = v_user) and (status = 'waiting' or (status = 'playing' and moved_at < now() - interval '10 minutes'));
  if exists (select 1 from public.duo_matches where (host_id = v_user or guest_id = v_user) and status = 'playing') then
    raise exception 'You are already in a match';
  end if;
  loop
    v_code := lpad((floor(random() * 1000000))::integer::text, 6, '0');
    exit when not exists (select 1 from public.duo_matches where code = v_code and status = 'waiting');
  end loop;
  insert into public.duo_matches (code, host_id) values (v_code, v_user) returning * into m;
  return public.duo_view(m);
end;
$$;

create or replace function public.duo_join(p_code text) returns jsonb
language plpgsql security definer set search_path = public
as $$
declare v_user uuid := auth.uid(); m public.duo_matches; v_today timestamptz;
begin
  if v_user is null then raise exception 'Sign in to play'; end if;
  if (select suspended from public.profiles where id = v_user) then raise exception 'Your account is suspended'; end if;
  select * into m from public.duo_matches where code = btrim(p_code) and status = 'waiting' and created_at > now() - interval '15 minutes' for update;
  if not found then raise exception 'That code is not open. Check it, or ask for a new one'; end if;
  if m.host_id = v_user then raise exception 'That is your own match. Share the code with a friend'; end if;
  if exists (select 1 from public.duo_matches where (host_id = v_user or guest_id = v_user) and status = 'playing' and moved_at > now() - interval '10 minutes') then
    raise exception 'You are already in a match';
  end if;
  -- Two accounts on the same phone cannot play each other.
  if exists (select 1 from public.account_devices a join public.account_devices b on a.device_id = b.device_id
             where a.user_id = v_user and b.user_id = m.host_id) then
    raise exception 'You need to play on your own phone, against someone else';
  end if;
  v_today := date_trunc('day', now() at time zone 'Africa/Lagos') at time zone 'Africa/Lagos';
  if (select count(*) from public.duo_matches
        where created_at >= v_today and status in ('playing', 'finished')
          and ((host_id = m.host_id and guest_id = v_user) or (host_id = v_user and guest_id = m.host_id))) >= public.duo_setting('duo_pair_daily', 3) then
    raise exception 'You two have already played the most you can today. Find someone else to play with';
  end if;
  update public.duo_matches set guest_id = v_user, status = 'playing', moved_at = now() where id = m.id returning * into m;
  return public.duo_view(m);
end;
$$;

create or replace function public.duo_get(p_id uuid) returns jsonb
language plpgsql security definer set search_path = public stable
as $$
declare m public.duo_matches;
begin
  select * into m from public.duo_matches where id = p_id and (host_id = auth.uid() or guest_id = auth.uid());
  if not found then raise exception 'Match not found'; end if;
  return public.duo_view(m);
end;
$$;

create or replace function public.duo_cancel(p_id uuid) returns void
language plpgsql security definer set search_path = public
as $$
begin
  update public.duo_matches set status = 'cancelled', finished_at = now() where id = p_id and host_id = auth.uid() and status = 'waiting';
end;
$$;

-- Does the board (42 characters, 7 columns x 6 rows, row 0 on top) hold four in a row for this disc?
create or replace function public.duo_has_four(p_board text, p_disc text) returns boolean
language plpgsql immutable
as $$
declare r integer; c integer; d record; k integer; ok boolean;
begin
  for r in 0..5 loop
    for c in 0..6 loop
      if substr(p_board, r * 7 + c + 1, 1) <> p_disc then continue; end if;
      for d in select * from (values (0, 1), (1, 0), (1, 1), (1, -1)) as t(dr, dc) loop
        ok := true;
        for k in 1..3 loop
          if r + d.dr * k > 5 or c + d.dc * k < 0 or c + d.dc * k > 6 or substr(p_board, (r + d.dr * k) * 7 + (c + d.dc * k) + 1, 1) <> p_disc then ok := false; exit; end if;
        end loop;
        if ok then return true; end if;
      end loop;
    end loop;
  end loop;
  return false;
end;
$$;

-- Pays both players for a finished match (once). Winner earns more; daily cap per player.
create or replace function public.duo_pay(m public.duo_matches, p_winner uuid, p_forfeit boolean) returns public.duo_matches
language plpgsql security definer set search_path = public
as $$
declare
  v_play integer := public.duo_setting('duo_points_play', 2);
  v_win integer := public.duo_setting('duo_points_win', 5);
  v_cap integer := public.duo_setting('duo_daily_cap', 6);
  v_today timestamptz := date_trunc('day', now() at time zone 'Africa/Lagos') at time zone 'Africa/Lagos';
  v_user uuid; v_amount integer; v_earned integer;
begin
  foreach v_user in array array[m.host_id, m.guest_id] loop
    v_amount := case
      when p_winner is not null and p_winner = v_user and not p_forfeit then v_play + v_win
      when p_forfeit and p_winner is not null and p_winner <> v_user then 0
      else v_play end;
    -- Only so many paid matches a day per player.
    select count(*) into v_earned from public.points_transactions where user_id = v_user and kind = 'duo' and created_at >= v_today;
    if v_earned >= v_cap then v_amount := 0; end if;
    if v_amount > 0 then
      insert into public.points_transactions (user_id, amount, kind, note) values (v_user, v_amount, 'duo', case when p_winner = v_user then 'Won a 2-player match' else 'Played a 2-player match' end);
    end if;
    if v_user = m.host_id then m.points_host := v_amount; else m.points_guest := v_amount; end if;
  end loop;
  return m;
end;
$$;

create or replace function public.duo_move(p_id uuid, p_col integer) returns jsonb
language plpgsql security definer set search_path = public
as $$
declare m public.duo_matches; v_seat smallint; v_disc text; v_row integer; v_pos integer;
begin
  select * into m from public.duo_matches where id = p_id and (host_id = auth.uid() or guest_id = auth.uid()) for update;
  if not found then raise exception 'Match not found'; end if;
  if m.status <> 'playing' then return public.duo_view(m); end if;
  v_seat := case when m.host_id = auth.uid() then 1 else 2 end;
  if m.turn <> v_seat then raise exception 'It is not your turn'; end if;
  if p_col is null or p_col < 0 or p_col > 6 then raise exception 'Pick a column from 1 to 7'; end if;
  v_disc := v_seat::text;
  v_row := -1;
  for v_pos in reverse 5..0 loop
    if substr(m.board, v_pos * 7 + p_col + 1, 1) = '.' then v_row := v_pos; exit; end if;
  end loop;
  if v_row < 0 then raise exception 'That column is full'; end if;
  m.board := overlay(m.board placing v_disc from v_row * 7 + p_col + 1 for 1);
  m.moved_at := now();
  if public.duo_has_four(m.board, v_disc) then
    m.status := 'finished'; m.result := 'win'; m.winner_id := auth.uid(); m.finished_at := now();
    m := public.duo_pay(m, auth.uid(), false);
  elsif position('.' in m.board) = 0 then
    m.status := 'finished'; m.result := 'draw'; m.finished_at := now();
    m := public.duo_pay(m, null, false);
  else
    m.turn := case when m.turn = 1 then 2 else 1 end;
  end if;
  update public.duo_matches set board = m.board, turn = m.turn, status = m.status, result = m.result, winner_id = m.winner_id,
    points_host = m.points_host, points_guest = m.points_guest, moved_at = m.moved_at, finished_at = m.finished_at where id = m.id;
  return public.duo_view(m);
end;
$$;

-- The player waiting for a move can end the match if the other one has been away for over a minute.
create or replace function public.duo_claim_timeout(p_id uuid) returns jsonb
language plpgsql security definer set search_path = public
as $$
declare m public.duo_matches; v_seat smallint;
begin
  select * into m from public.duo_matches where id = p_id and (host_id = auth.uid() or guest_id = auth.uid()) for update;
  if not found then raise exception 'Match not found'; end if;
  v_seat := case when m.host_id = auth.uid() then 1 else 2 end;
  if m.status = 'playing' and m.turn <> v_seat and m.moved_at < now() - interval '60 seconds' then
    m.status := 'finished'; m.result := 'forfeit'; m.winner_id := auth.uid(); m.finished_at := now();
    m := public.duo_pay(m, auth.uid(), true);
    update public.duo_matches set status = m.status, result = m.result, winner_id = m.winner_id, points_host = m.points_host,
      points_guest = m.points_guest, finished_at = m.finished_at where id = m.id;
  end if;
  return public.duo_view(m);
end;
$$;

revoke all on function public.duo_setting(text, integer), public.duo_view(public.duo_matches), public.duo_has_four(text, text), public.duo_pay(public.duo_matches, uuid, boolean) from public, anon, authenticated;
revoke all on function public.duo_create(), public.duo_join(text), public.duo_get(uuid), public.duo_cancel(uuid), public.duo_move(uuid, integer), public.duo_claim_timeout(uuid) from public, anon;
grant execute on function public.duo_create(), public.duo_join(text), public.duo_get(uuid), public.duo_cancel(uuid), public.duo_move(uuid, integer), public.duo_claim_timeout(uuid) to authenticated;

notify pgrst, 'reload schema';
