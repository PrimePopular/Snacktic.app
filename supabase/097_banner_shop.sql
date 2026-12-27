-- 097: animated profile banners you buy with Crumb Points. Run after 096. Safe to run twice.
-- The banner pictures live in the app (public/banners). This file only holds what changes: price, rarity, limit, season, who owns what.
-- The owner sets all of it in Admin > Banners. A banner with no row, or switched off, is simply not in the shop. People who own one keep it.

create table if not exists public.banner_shop (
  slug text primary key check (slug ~ '^[a-z0-9-]{3,40}$'),
  price integer not null default 100 check (price >= 0),
  rarity text not null default 'common' check (rarity in ('common', 'rare', 'epic', 'legendary')),
  stock integer check (stock is null or stock > 0),
  sold integer not null default 0,
  starts_at timestamptz,
  ends_at timestamptz,
  active boolean not null default false
);
alter table public.banner_shop enable row level security;
revoke all on public.banner_shop from anon, authenticated;

create table if not exists public.banner_owned (
  user_id uuid not null references public.profiles (id) on delete cascade,
  slug text not null,
  bought_at timestamptz not null default now(),
  primary key (user_id, slug)
);
alter table public.banner_owned enable row level security;
revoke all on public.banner_owned from anon, authenticated;

-- Seeded switched off: nothing is for sale until the owner sets a price and turns it on.
insert into public.banner_shop (slug, price, rarity) values
  ('moonlit-jasmine', 300, 'rare'), ('ember-lily', 300, 'rare'), ('digit-galaxy', 600, 'epic'),
  ('burning-bouquet', 600, 'epic'), ('crimson-farewell', 1200, 'legendary'), ('ice-bloom', 1200, 'legendary')
on conflict (slug) do nothing;

alter table public.points_transactions drop constraint if exists points_transactions_kind_check;
alter table public.points_transactions add constraint points_transactions_kind_check check (kind in
  ('game_award', 'campaign_award', 'gift_sent', 'gift_received', 'redemption', 'admin_adjustment', 'ad_view', 'game_retry', 'game_purchase',
   'game_speed', 'treasure', 'signup_bonus', 'daily_login', 'event_view', 'tour', 'reversal', 'referral', 'gallery', 'duo',
   'spread_give', 'spread_claim', 'spread_refund', 'banner_buy'));

-- A banner can be an animated one, written "anim:<slug>". Only someone who owns it may wear it.
alter table public.profiles drop constraint if exists profiles_banner_ok;
alter table public.profiles add constraint profiles_banner_ok
  check (banner is null or banner ~ '^[a-z]{3,12}$' or banner ~ '^img:[A-Za-z0-9/_.-]{5,120}$' or banner ~ '^anim:[a-z0-9-]{3,40}$');

create or replace function public.profiles_check_anim_banner() returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  if new.banner is not null and new.banner like 'anim:%' and new.banner is distinct from old.banner then
    if not exists (select 1 from public.banner_owned where user_id = new.id and slug = substr(new.banner, 6)) and not coalesce(public.is_owner(), false) then
      raise exception 'You do not own that banner';
    end if;
  end if;
  return new;
end $$;
drop trigger if exists profiles_anim_banner on public.profiles;
create trigger profiles_anim_banner before update of banner on public.profiles for each row execute function public.profiles_check_anim_banner();

-- The shop: what is on sale now, and which ones you own. Sold-out and ended banners are not listed (owned ones still show in "my banners").
create or replace function public.banner_shop_list() returns jsonb
language sql stable security definer set search_path = public
as $$
  select coalesce(jsonb_agg(jsonb_build_object('slug', s.slug, 'price', s.price, 'rarity', s.rarity, 'left', case when s.stock is null then null else s.stock - s.sold end,
           'endsAt', s.ends_at, 'owned', exists (select 1 from public.banner_owned o where o.user_id = auth.uid() and o.slug = s.slug)) order by s.price, s.slug), '[]'::jsonb)
  from public.banner_shop s
  where s.active and (s.starts_at is null or s.starts_at <= now()) and (s.ends_at is null or s.ends_at > now()) and (s.stock is null or s.sold < s.stock);
$$;

create or replace function public.my_banners() returns text[]
language sql stable security definer set search_path = public
as $$ select coalesce(array_agg(slug order by bought_at), '{}') from public.banner_owned where user_id = auth.uid(); $$;

create or replace function public.buy_banner(p_slug text) returns text
language plpgsql security definer set search_path = public
as $$
declare uid uuid := auth.uid(); s public.banner_shop%rowtype; bal integer;
begin
  if uid is null then raise exception 'Sign in first'; end if;
  perform pg_advisory_xact_lock(hashtext(uid::text));
  select * into s from public.banner_shop where slug = p_slug for update;
  if not found or not s.active or (s.starts_at is not null and s.starts_at > now()) or (s.ends_at is not null and s.ends_at <= now()) then raise exception 'That banner is not for sale right now'; end if;
  if s.stock is not null and s.sold >= s.stock then raise exception 'That banner is sold out'; end if;
  if exists (select 1 from public.banner_owned where user_id = uid and slug = p_slug) then raise exception 'You already own this banner'; end if;
  select coalesce(sum(amount), 0) into bal from public.points_transactions where user_id = uid;
  if bal < s.price then raise exception 'You need % points for this banner. You have %.', s.price, bal; end if;
  if s.price > 0 then insert into public.points_transactions (user_id, amount, kind, note) values (uid, -s.price, 'banner_buy', 'Bought a profile banner'); end if;
  insert into public.banner_owned (user_id, slug) values (uid, p_slug);
  update public.banner_shop set sold = sold + 1 where slug = p_slug;
  return p_slug;
end $$;

-- Owner only: every banner with its numbers.
create or replace function public.owner_banner_list() returns jsonb
language plpgsql stable security definer set search_path = public
as $$
begin
  if not coalesce(public.is_owner(), false) then raise exception 'Owner only'; end if;
  return (select coalesce(jsonb_agg(jsonb_build_object('slug', slug, 'price', price, 'rarity', rarity, 'stock', stock, 'sold', sold, 'startsAt', starts_at, 'endsAt', ends_at, 'active', active) order by slug), '[]'::jsonb) from public.banner_shop);
end $$;

create or replace function public.owner_set_banner(p_slug text, p_price integer, p_rarity text, p_stock integer, p_starts timestamptz, p_ends timestamptz, p_active boolean) returns void
language plpgsql security definer set search_path = public
as $$
begin
  if not coalesce(public.is_owner(), false) then raise exception 'Owner only'; end if;
  insert into public.banner_shop (slug, price, rarity, stock, starts_at, ends_at, active)
    values (p_slug, greatest(0, coalesce(p_price, 0)), coalesce(p_rarity, 'common'), nullif(p_stock, 0), p_starts, p_ends, coalesce(p_active, false))
  on conflict (slug) do update set price = excluded.price, rarity = excluded.rarity, stock = excluded.stock, starts_at = excluded.starts_at, ends_at = excluded.ends_at, active = excluded.active;
end $$;

revoke all on function public.banner_shop_list(), public.my_banners(), public.buy_banner(text), public.owner_banner_list(),
  public.owner_set_banner(text, integer, text, integer, timestamptz, timestamptz, boolean) from public, anon;
grant execute on function public.banner_shop_list(), public.my_banners(), public.buy_banner(text), public.owner_banner_list(),
  public.owner_set_banner(text, integer, text, integer, timestamptz, timestamptz, boolean) to authenticated;
notify pgrst, 'reload schema';
