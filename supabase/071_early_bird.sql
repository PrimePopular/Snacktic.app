-- 071: Early Bird. The first person ever to open something (an event, place, shop, story or reward) is offered the Early Bird badge, once.
-- Early Bird holders see and can buy discounted rewards 48 hours before everyone else (the discount's start date is what counts).
-- Admins, editors and the owner never earn it, and neither does a second account on a phone that already has one.
-- Safe to run more than once. Run after 070.

create table if not exists public.first_opens (
  kind text not null check (kind in ('event', 'place', 'shop', 'news', 'reward', 'billboard', 'game')),
  item_id text not null check (char_length(item_id) between 1 and 80),
  user_id uuid not null references public.profiles(id) on delete cascade,
  opened_at timestamptz not null default now(),
  primary key (kind, item_id)
);
alter table public.first_opens enable row level security;
revoke all on public.first_opens from public, anon, authenticated;

insert into public.badge_types (slug, name, description, emoji, color, grants_role, abilities, max_supply, transferable, reclaimable, requirement_note)
values ('early-bird', 'Early Bird', 'You were the very first to open something on Snacktic. You now see discounts before everyone else.', '🐦', '#f28c28', null,
        '{early_discounts}', null, false, false, 'First person ever to open something.')
on conflict (slug) do nothing;

create or replace function public.record_open(p_kind text, p_item text) returns void
language plpgsql security definer set search_path = public
as $$
declare v_user uuid := auth.uid(); v_role text; v_hidden boolean; t public.badge_types; v_serial integer; v_new boolean;
begin
  if v_user is null or p_kind is null or p_item is null then return; end if;
  select role, hidden into v_role, v_hidden from public.profiles where id = v_user;
  if v_role is null or v_role in ('owner', 'admin', 'editor') or coalesce(v_hidden, false) then return; end if;
  insert into public.first_opens (kind, item_id, user_id) values (p_kind, left(p_item, 80), v_user) on conflict do nothing;
  get diagnostics v_new = row_count;
  if not v_new then return; end if;
  select * into t from public.badge_types where slug = 'early-bird' and active;
  if not found then return; end if;
  if exists (select 1 from public.member_badges where type_id = t.id and user_id = v_user) then return; end if;
  -- A second account on a phone that already has an Early Bird does not count.
  if exists (select 1 from public.account_devices a join public.account_devices b on a.device_id = b.device_id
             join public.member_badges m on m.user_id = b.user_id and m.type_id = t.id
             where a.user_id = v_user and b.user_id <> v_user) then return; end if;
  select min(s) into v_serial from generate_series(1, coalesce(t.max_supply, (select count(*) + 1 from public.member_badges where type_id = t.id)::integer)) s
    where not exists (select 1 from public.member_badges where type_id = t.id and serial = s);
  if v_serial is null then return; end if;
  insert into public.member_badges (type_id, user_id, serial) values (t.id, v_user, v_serial);
end;
$$;
revoke all on function public.record_open(text, text) from public, anon;
grant execute on function public.record_open(text, text) to authenticated;

create or replace function public.bonus_price_for(p_user uuid, p_reward public.rewards)
returns integer
language plpgsql security definer set search_path = public
as $$
declare
  v_set public.bonus_settings%rowtype;
  v_created timestamptz;
  v_used integer;
  v_price integer := p_reward.cost_points;
begin
  -- A limit per person applies to every reward.
  if p_reward.per_user_limit is not null then
    select (select count(*) from public.redemptions where user_id = p_user and reward_id = p_reward.id)
         + (select count(*) from public.digital_purchases where user_id = p_user and reward_id = p_reward.id) into v_used;
    if v_used >= p_reward.per_user_limit then raise exception 'You have reached the limit for this reward'; end if;
  end if;

  if p_reward.is_bonus then
    select * into v_set from public.bonus_settings limit 1;
    if not v_set.enabled then raise exception 'Bonus offers are paused right now'; end if;
    if p_reward.bonus_cost is null then raise exception 'That offer is not ready yet'; end if;
    if p_reward.bonus_ends_at is not null and p_reward.bonus_ends_at < now() then raise exception 'That offer has ended'; end if;
    select created_at into v_created from public.profiles where id = p_user;
    if v_created is null or v_created <= now() - make_interval(days => v_set.eligibility_days) then
      raise exception 'This offer is for new members only';
    end if;
    if (select count(*) from public.bonus_claims where user_id = p_user and reward_id = p_reward.id) >= p_reward.bonus_limit_per_user then
      raise exception 'You have already claimed this offer';
    end if;
    return p_reward.bonus_cost;
  end if;

  -- An ordinary percentage discount, only inside its dates.
  if p_reward.discount_percent is not null
     and (p_reward.discount_starts_at is null
          or p_reward.discount_starts_at - (case when exists (
               select 1 from public.member_badges m join public.badge_types t on t.id = m.type_id
               where m.user_id = p_user and m.status = 'active' and t.active and 'early_discounts' = any (t.abilities)) then interval '48 hours' else interval '0' end) <= now())
     and (p_reward.discount_ends_at is null or p_reward.discount_ends_at > now()) then
    v_price := greatest(1, ceil(p_reward.cost_points * (100 - p_reward.discount_percent) / 100.0)::integer);
  end if;
  return v_price;
end;
$$;
notify pgrst, 'reload schema';
