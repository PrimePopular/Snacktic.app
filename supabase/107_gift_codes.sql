-- 107: gift cards with a pool of codes. Run after 106. Safe to run twice.
-- The owner pastes many codes for one gift card reward (Admin > Rewards > the reward > Gift card codes). Each student who buys it gets ONE
-- code, shown as text with a Copy button, and can see it again later in Profile > Activity. The stock of the reward always equals the
-- number of unused codes. When the codes run out the reward is sold out. Nobody but the buyer can see a code that was given out.
-- This works for every way of buying (store, Page X, bonus) because it hooks into the purchase record itself.
create table if not exists public.gift_codes (
  id uuid primary key default gen_random_uuid(),
  reward_id uuid not null references public.rewards (id) on delete cascade,
  code text not null check (char_length(code) between 3 and 200),
  created_at timestamptz not null default now(),
  claimed_by uuid references public.profiles (id) on delete set null,
  claimed_at timestamptz,
  unique (reward_id, code)
);
create index if not exists gift_codes_free on public.gift_codes (reward_id, created_at) where claimed_at is null;
alter table public.gift_codes enable row level security;
revoke all on public.gift_codes from anon, authenticated;

create or replace function public.digital_purchase_gift_code() returns trigger
language plpgsql security definer set search_path = public
as $$
declare g public.gift_codes%rowtype;
begin
  if new.reward_id is not null and exists (select 1 from public.rewards r where r.id = new.reward_id and r.product_type = 'gift_card') then
    select * into g from public.gift_codes where reward_id = new.reward_id and claimed_at is null order by created_at, id limit 1 for update skip locked;
    if not found then raise exception 'That reward is sold out'; end if;
    update public.gift_codes set claimed_by = new.user_id, claimed_at = now() where id = g.id;
    new.url := g.code;
  end if;
  return new;
end $$;
drop trigger if exists digital_purchases_gift_code on public.digital_purchases;
create trigger digital_purchases_gift_code before insert on public.digital_purchases for each row execute function public.digital_purchase_gift_code();

-- Owner: add codes (one per line, up to 500 at a time). Returns how many were new and how many are left.
create or replace function public.owner_add_gift_codes(p_reward uuid, p_codes text) returns jsonb
language plpgsql security definer set search_path = public
as $$
declare n integer; left_n integer;
begin
  if not coalesce(public.is_owner(), false) then raise exception 'Owner only'; end if;
  if not exists (select 1 from public.rewards where id = p_reward and kind = 'digital' and product_type = 'gift_card') then raise exception 'Choose the type Gift card for this reward first, and save it'; end if;
  with c as (select distinct btrim(x) as code from regexp_split_to_table(coalesce(p_codes, ''), E'[\\r\\n]+') x where char_length(btrim(x)) between 3 and 200 limit 500)
  insert into public.gift_codes (reward_id, code) select p_reward, code from c on conflict do nothing;
  get diagnostics n = row_count;
  select count(*) into left_n from public.gift_codes where reward_id = p_reward and claimed_at is null;
  update public.rewards set stock = left_n where id = p_reward;
  -- the buying code wants a file link to exist; a gift card has none, so keep a harmless placeholder
  insert into public.reward_files (reward_id, url) values (p_reward, 'https://snacktic.com/gift-card') on conflict (reward_id) do nothing;
  return jsonb_build_object('added', n, 'left', left_n);
end $$;

create or replace function public.owner_gift_code_counts(p_reward uuid) returns jsonb
language plpgsql stable security definer set search_path = public
as $$
begin
  if not coalesce(public.is_owner(), false) then raise exception 'Owner only'; end if;
  return jsonb_build_object('left', (select count(*) from public.gift_codes where reward_id = p_reward and claimed_at is null),
                            'sold', (select count(*) from public.gift_codes where reward_id = p_reward and claimed_at is not null));
end $$;

-- Owner: delete the codes nobody has received yet (to fix a bad paste). Given-out codes stay.
create or replace function public.owner_clear_gift_codes(p_reward uuid) returns integer
language plpgsql security definer set search_path = public
as $$
declare n integer;
begin
  if not coalesce(public.is_owner(), false) then raise exception 'Owner only'; end if;
  delete from public.gift_codes where reward_id = p_reward and claimed_at is null;
  get diagnostics n = row_count;
  update public.rewards set stock = 0 where id = p_reward;
  return n;
end $$;

revoke all on function public.owner_add_gift_codes(uuid, text), public.owner_gift_code_counts(uuid), public.owner_clear_gift_codes(uuid) from public, anon;
grant execute on function public.owner_add_gift_codes(uuid, text), public.owner_gift_code_counts(uuid), public.owner_clear_gift_codes(uuid) to authenticated;
notify pgrst, 'reload schema';
