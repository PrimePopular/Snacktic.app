-- 104: the Snacktic points bank. Run after 103. Safe to run twice.
-- Every point that leaves a person without going to another person lands here, so each point is accounted for:
--   spent on a reward, a game retry or speed-up, a banner, or taken back by a reversal or an admin adjustment.
-- A refund (a reversal that gives points back) takes them out of the bank again. Unclaimed post points already go to snacktic_pool.
create table if not exists public.snacktic_bank (
  id uuid primary key default gen_random_uuid(),
  tx_id uuid unique,
  user_id uuid,
  amount integer not null check (amount <> 0),   -- plus: into the bank. minus: out of the bank (a refund).
  kind text not null,
  created_at timestamptz not null default now()
);
alter table public.snacktic_bank enable row level security;
revoke all on public.snacktic_bank from anon, authenticated;

-- What a transaction does to the bank. null = nothing (earnings, gifts between people, post points).
create or replace function public.bank_delta(p_kind text, p_amount integer) returns integer
language sql immutable as $$
  select case
    when p_kind in ('redemption', 'game_retry', 'game_purchase', 'game_speed', 'banner_buy', 'admin_adjustment') and p_amount < 0 then -p_amount
    when p_kind = 'reversal' then -p_amount
    else null end
$$;

create or replace function public.points_bank_trigger() returns trigger
language plpgsql security definer set search_path = public as $$
declare d integer := public.bank_delta(new.kind, new.amount);
begin
  if d is not null and d <> 0 then
    insert into public.snacktic_bank (tx_id, user_id, amount, kind) values (new.id, new.user_id, d, new.kind) on conflict (tx_id) do nothing;
  end if;
  return new;
end $$;
drop trigger if exists points_bank_after_insert on public.points_transactions;
create trigger points_bank_after_insert after insert on public.points_transactions for each row execute function public.points_bank_trigger();

-- Old spending counts too (once).
insert into public.snacktic_bank (tx_id, user_id, amount, kind, created_at)
select t.id, t.user_id, public.bank_delta(t.kind, t.amount), t.kind, t.created_at
from public.points_transactions t
where public.bank_delta(t.kind, t.amount) is not null and public.bank_delta(t.kind, t.amount) <> 0
on conflict (tx_id) do nothing;

-- Owner only: the whole picture in one place.
create or replace function public.owner_points_bank() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare created bigint; held bigint; spent bigint; pool bigint;
begin
  if not coalesce(public.is_owner(), false) then raise exception 'Owner only'; end if;
  select coalesce(sum(amount), 0) into created from public.points_transactions
    where amount > 0 and kind in ('game_award', 'campaign_award', 'ad_view', 'treasure', 'signup_bonus', 'daily_login', 'event_view', 'tour', 'referral', 'gallery', 'duo', 'admin_adjustment');
  select coalesce(sum(amount), 0) into held from public.points_transactions;
  select coalesce(sum(amount), 0) into spent from public.snacktic_bank;
  select coalesce(sum(amount), 0) into pool from public.snacktic_pool;
  return jsonb_build_object('created', created, 'held', held, 'bank', spent, 'pool', pool, 'total', spent + pool);
end $$;
revoke all on function public.owner_points_bank() from public, anon;
grant execute on function public.owner_points_bank() to authenticated;
notify pgrst, 'reload schema';
