-- 075: vendor rewards (replaces the idea in 074, so you can skip 074; this file works whether or not 074 was run).
-- The Rewards store is YOURS. You make the reward as usual (picture, description, points price, stock, per-person limit), then in
-- Admin > Vendors you link it to a vendor. A student buys it with Crumb Points and gets ONE unique code plus a WhatsApp button that
-- opens a chat with the vendor. The vendor pastes the code on their own screen, checks it is theirs and marks it used. Snacktic
-- never touches the money. A linked reward must stay up for its agreed time (default 30 days, in exchange for the vendor's free
-- advert). A vendor who needs to stop early asks, with a reason, and you decide.
-- Run once in the Supabase SQL editor (after 073).

-- Tidy up the first idea (074) if it was run.
drop function if exists public.list_offers();
drop function if exists public.claim_voucher(uuid);
drop function if exists public.owner_save_offer(uuid, text, text, text, timestamptz, integer);
drop function if exists public.owner_set_offer_active(uuid, boolean);
drop function if exists public.owner_offers();
drop function if exists public.vendor_my_offers();
drop function if exists public.make_voucher_code();
drop table if exists public.vouchers cascade;
drop table if exists public.vendor_offers cascade;

alter table public.rewards add column if not exists vendor_id uuid references public.profiles(id) on delete set null;
alter table public.rewards add column if not exists live_until timestamptz;

create table public.vouchers (
  id uuid primary key default gen_random_uuid(),
  reward_id uuid not null references public.rewards(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  code text not null unique,
  points_cost integer not null default 0,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  used_at timestamp with time zone
);
create index vouchers_user_idx on public.vouchers (user_id, created_at desc);
alter table public.vouchers enable row level security;

create table if not exists public.reward_end_requests (
  id uuid primary key default gen_random_uuid(),
  reward_id uuid not null references public.rewards(id) on delete cascade,
  vendor_id uuid not null references public.profiles(id) on delete cascade,
  reason text not null check (length(reason) between 5 and 400),
  status text not null default 'pending' check (status in ('pending', 'approved', 'declined')),
  created_at timestamptz not null default now()
);
alter table public.reward_end_requests enable row level security;
-- No policies: everything goes through the functions below.

create or replace function public.make_voucher_code() returns text
language plpgsql volatile as $$
declare v_alpha constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; v_code text; v_i int;
begin
  loop
    v_code := 'SNK-';
    for v_i in 1..6 loop v_code := v_code || substr(v_alpha, 1 + floor(random() * length(v_alpha))::int, 1); end loop;
    exit when not exists (select 1 from public.vouchers where code = v_code);
  end loop;
  return v_code;
end $$;

-- Owner: link a reward to a vendor (or pass null to unlink). The reward must then stay up for p_days (default 30).
create or replace function public.owner_set_reward_vendor(p_reward uuid, p_vendor uuid, p_days integer default 30) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not coalesce(public.is_owner(), false) then raise exception 'Owner only'; end if;
  if p_vendor is null then
    update public.rewards set vendor_id = null, live_until = null where id = p_reward;
    return;
  end if;
  if not exists (select 1 from public.vendors where user_id = p_vendor) then raise exception 'That person is not a vendor'; end if;
  update public.rewards set vendor_id = p_vendor, live_until = now() + make_interval(days => greatest(coalesce(p_days, 30), 1)) where id = p_reward;
end $$;

-- The vendor list now also shows each vendor's linked rewards.
drop function if exists public.owner_vendors();
create or replace function public.owner_vendors() returns table (user_id uuid, username text, email text, business text, whatsapp text, terms_accepted_at timestamptz, ads jsonb, rewards jsonb)
language plpgsql stable security definer set search_path = public as $$
begin
  if not coalesce(public.is_owner(), false) then raise exception 'Owner only'; end if;
  return query
    select v.user_id, p.username, u.email::text, v.business, v.whatsapp, v.terms_accepted_at,
           coalesce((select jsonb_agg(jsonb_build_object('id', a.id, 'title', a.title)) from public.ads a where a.vendor_id = v.user_id), '[]'::jsonb),
           coalesce((select jsonb_agg(jsonb_build_object('id', r.id, 'title', r.name, 'active', r.active, 'liveUntil', r.live_until)) from public.rewards r where r.vendor_id = v.user_id), '[]'::jsonb)
    from public.vendors v join public.profiles p on p.id = v.user_id join auth.users u on u.id = v.user_id
    order by v.created_at desc;
end $$;
revoke all on function public.owner_vendors() from public, anon;
grant execute on function public.owner_vendors() to authenticated;

-- Everyone can ask which rewards are vendor vouchers (the store uses it to show them correctly).
create or replace function public.vendor_reward_ids() returns uuid[]
language sql stable security definer set search_path = public as $$
  select coalesce(array_agg(id), '{}') from public.rewards where vendor_id is not null
$$;

-- Buy a voucher with Crumb Points. Repeat buying is allowed unless the reward has a per-person limit.
create or replace function public.buy_vendor_voucher(p_reward uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
#variable_conflict use_column
declare
  v_user uuid := auth.uid(); v_reward public.rewards%rowtype; v_biz text; v_wa text; v_balance integer; v_cost integer; v_code text; v_exp timestamptz; v_have bigint;
begin
  if v_user is null then raise exception 'Sign in to get this'; end if;
  if (select suspended from public.profiles where id = v_user) then raise exception 'Your account is suspended'; end if;
  if (select role from public.profiles where id = v_user) = 'vendor' then raise exception 'Vendor accounts cannot buy vouchers'; end if;
  select * into v_reward from public.rewards where id = p_reward and active and vendor_id is not null for update;
  if not found then raise exception 'That reward is not available'; end if;
  if v_reward.stock is not null and v_reward.stock <= 0 then raise exception 'That reward is sold out'; end if;
  if v_reward.per_user_limit is not null then
    select count(*) into v_have from public.vouchers where user_id = v_user and reward_id = p_reward;
    if v_have >= v_reward.per_user_limit then raise exception 'You have reached the limit for this reward'; end if;
  end if;
  select business, whatsapp into v_biz, v_wa from public.vendors where user_id = v_reward.vendor_id;
  perform 1 from public.profiles where id = v_user for update;
  v_cost := public.bonus_price_for(v_user, v_reward);
  select coalesce(sum(t.amount), 0) into v_balance from public.points_transactions t where t.user_id = v_user;
  if v_balance < v_cost then raise exception 'Not enough Crumb Points'; end if;
  v_code := public.make_voucher_code();
  v_exp := now() + interval '60 days';
  insert into public.vouchers (reward_id, user_id, code, points_cost, expires_at) values (p_reward, v_user, v_code, v_cost, v_exp);
  insert into public.points_transactions (user_id, amount, kind, note) values (v_user, -v_cost, 'redemption', 'Voucher: ' || v_reward.name);
  if v_reward.stock is not null then update public.rewards set stock = stock - 1 where id = p_reward; end if;
  return jsonb_build_object('code', v_code, 'business', v_biz, 'whatsapp', v_wa, 'title', v_reward.name, 'expiresAt', v_exp, 'status', 'unused');
end $$;

-- A student's own vouchers.
create or replace function public.my_vouchers() returns table (code text, title text, business text, whatsapp text, status text, expires_at timestamptz, bought_at timestamptz)
language sql stable security definer set search_path = public as $$
  select m.code, r.name, v.business, v.whatsapp,
         case when m.used_at is not null then 'used' when m.expires_at < now() then 'expired' else 'unused' end,
         m.expires_at, m.created_at
  from public.vouchers m join public.rewards r on r.id = m.reward_id left join public.vendors v on v.user_id = r.vendor_id
  where m.user_id = auth.uid() order by m.created_at desc
$$;

-- Vendor: their rewards with how many were bought and used.
create or replace function public.vendor_my_rewards() returns table (reward_id uuid, title text, active boolean, live_until timestamptz, stock integer, bought bigint, used bigint, end_requested boolean)
language plpgsql stable security definer set search_path = public as $$
begin
  if not exists (select 1 from public.vendors where user_id = auth.uid()) then raise exception 'Vendors only'; end if;
  return query
    select r.id, r.name, r.active, r.live_until, r.stock,
           (select count(*) from public.vouchers x where x.reward_id = r.id),
           (select count(*) from public.vouchers x where x.reward_id = r.id and x.used_at is not null),
           exists (select 1 from public.reward_end_requests q where q.reward_id = r.id and q.status = 'pending')
    from public.rewards r where r.vendor_id = auth.uid() order by r.created_at desc;
end $$;

-- Vendor: ask to end a reward early. After its agreed time it ends at once; before that, the owner decides.
create or replace function public.vendor_request_end(p_reward uuid, p_reason text) returns text
language plpgsql security definer set search_path = public as $$
declare r public.rewards%rowtype;
begin
  if not exists (select 1 from public.vendors where user_id = auth.uid()) then raise exception 'Vendors only'; end if;
  select * into r from public.rewards where id = p_reward and vendor_id = auth.uid();
  if not found then raise exception 'Not your reward'; end if;
  if coalesce(length(trim(p_reason)), 0) < 5 then raise exception 'Please say why (a few words)'; end if;
  if r.live_until is null or r.live_until <= now() then
    update public.rewards set active = false where id = p_reward;
    return 'ended';
  end if;
  if exists (select 1 from public.reward_end_requests where reward_id = p_reward and status = 'pending') then raise exception 'You already asked. The Snacktic team will reply soon.'; end if;
  insert into public.reward_end_requests (reward_id, vendor_id, reason) values (p_reward, auth.uid(), left(trim(p_reason), 400));
  return 'requested';
end $$;

create or replace function public.owner_end_requests() returns table (request_id uuid, reward_id uuid, reward text, business text, reason text, live_until timestamptz, created_at timestamptz)
language plpgsql stable security definer set search_path = public as $$
begin
  if not coalesce(public.is_owner(), false) then raise exception 'Owner only'; end if;
  return query
    select q.id, q.reward_id, r.name, v.business, q.reason, r.live_until, q.created_at
    from public.reward_end_requests q join public.rewards r on r.id = q.reward_id join public.vendors v on v.user_id = q.vendor_id
    where q.status = 'pending' order by q.created_at;
end $$;

create or replace function public.owner_resolve_end_request(p_request uuid, p_approve boolean) returns void
language plpgsql security definer set search_path = public as $$
declare q public.reward_end_requests%rowtype;
begin
  if not coalesce(public.is_owner(), false) then raise exception 'Owner only'; end if;
  select * into q from public.reward_end_requests where id = p_request and status = 'pending';
  if not found then raise exception 'That request is already answered'; end if;
  update public.reward_end_requests set status = case when p_approve then 'approved' else 'declined' end where id = p_request;
  if p_approve then update public.rewards set active = false where id = q.reward_id; end if;
end $$;

-- Vendor: look up a code a student sent. Only codes for THEIR rewards; anything else answers the same way.
create or replace function public.vendor_check_voucher(p_code text) returns table (code text, title text, discount text, username text, status text, expires_at timestamptz, used_at timestamptz)
language plpgsql stable security definer set search_path = public as $$
begin
  if not exists (select 1 from public.vendors where user_id = auth.uid()) then raise exception 'Vendors only'; end if;
  return query
    select m.code, r.name, ''::text, p.username,
           case when m.used_at is not null then 'used' when m.expires_at < now() then 'expired' else 'valid' end,
           m.expires_at, m.used_at
    from public.vouchers m join public.rewards r on r.id = m.reward_id join public.profiles p on p.id = m.user_id
    where m.code = upper(trim(p_code)) and r.vendor_id = auth.uid();
  if not found then raise exception 'No voucher with that code for your rewards'; end if;
end $$;

create or replace function public.vendor_redeem_voucher(p_code text) returns text
language plpgsql security definer set search_path = public as $$
declare m public.vouchers%rowtype;
begin
  if not exists (select 1 from public.vendors where user_id = auth.uid()) then raise exception 'Vendors only'; end if;
  select x.* into m from public.vouchers x join public.rewards r on r.id = x.reward_id
    where x.code = upper(trim(p_code)) and r.vendor_id = auth.uid() for update of x;
  if not found then raise exception 'No voucher with that code for your rewards'; end if;
  if m.used_at is not null then raise exception 'This voucher was already used'; end if;
  if m.expires_at < now() then raise exception 'This voucher has expired'; end if;
  update public.vouchers set used_at = now() where id = m.id;
  return 'used';
end $$;

revoke all on function public.owner_set_reward_vendor(uuid, uuid, integer), public.vendor_reward_ids(), public.buy_vendor_voucher(uuid), public.my_vouchers(),
  public.vendor_my_rewards(), public.vendor_request_end(uuid, text), public.owner_end_requests(), public.owner_resolve_end_request(uuid, boolean),
  public.vendor_check_voucher(text), public.vendor_redeem_voucher(text), public.make_voucher_code() from public, anon;
grant execute on function public.owner_set_reward_vendor(uuid, uuid, integer), public.vendor_reward_ids(), public.buy_vendor_voucher(uuid), public.my_vouchers(),
  public.vendor_my_rewards(), public.vendor_request_end(uuid, text), public.owner_end_requests(), public.owner_resolve_end_request(uuid, boolean),
  public.vendor_check_voucher(text), public.vendor_redeem_voucher(text) to authenticated;
grant execute on function public.vendor_reward_ids() to anon;
notify pgrst, 'reload schema';
