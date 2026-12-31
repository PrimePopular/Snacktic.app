-- 115: Style shop. Students buy themes, backgrounds, frames, decorations, layouts, effects and cosmetic badges with points.
-- The pictures live in the app. This file holds what changes: price, rarity, limit, on/off, and who owns what.
-- The owner sets all of it in Admin > Style shop. Switch an item or a whole section off and it leaves the shop; people who own it keep it.
-- Points spent here go to the Snacktic account (points_transactions kind 'style_buy' is counted like the banner shop).

create table if not exists public.style_shop (
  slug text primary key check (slug ~ '^[a-z]{2,12}-[a-z0-9-]{2,30}$'),
  kind text not null check (kind in ('theme', 'background', 'frame', 'decoration', 'layout', 'effect', 'badge')),
  price integer not null default 100 check (price >= 0),
  rarity text not null default 'common' check (rarity in ('common', 'rare', 'epic', 'legendary')),
  stock integer check (stock is null or stock > 0),
  sold integer not null default 0,
  active boolean not null default true
);
alter table public.style_shop enable row level security;
revoke all on public.style_shop from anon, authenticated;

create table if not exists public.style_owned (
  user_id uuid not null references public.profiles (id) on delete cascade,
  slug text not null,
  bought_at timestamptz not null default now(),
  primary key (user_id, slug)
);
alter table public.style_owned enable row level security;
revoke all on public.style_owned from anon, authenticated;

insert into public.style_shop (slug, kind, price, rarity) values
  ('theme-orange', 'theme', 0, 'common'), ('theme-pink', 'theme', 250, 'common'), ('theme-lilac', 'theme', 250, 'common'), ('theme-mint', 'theme', 250, 'common'),
  ('theme-sky', 'theme', 250, 'common'), ('theme-lemon', 'theme', 250, 'common'), ('theme-coral', 'theme', 250, 'common'), ('theme-sand', 'theme', 250, 'common'),
  ('theme-custom', 'theme', 1500, 'epic'),
  ('bg-dots', 'background', 400, 'common'), ('bg-stripes', 'background', 400, 'common'), ('bg-grid', 'background', 400, 'common'), ('bg-checks', 'background', 400, 'common'),
  ('bg-sunrise', 'background', 600, 'rare'), ('bg-confetti', 'background', 600, 'rare'), ('bg-waves', 'background', 600, 'rare'), ('bg-aurora', 'background', 900, 'epic'),
  ('frame-dashed', 'frame', 300, 'common'), ('frame-ink', 'frame', 300, 'common'), ('frame-double', 'frame', 400, 'common'),
  ('frame-glow', 'frame', 600, 'rare'), ('frame-gold', 'frame', 800, 'rare'), ('frame-rainbow', 'frame', 1200, 'epic'),
  ('deco-sparkle', 'decoration', 400, 'common'), ('deco-flower', 'decoration', 400, 'common'), ('deco-phones', 'decoration', 500, 'common'),
  ('deco-cap', 'decoration', 600, 'rare'), ('deco-flame', 'decoration', 600, 'rare'), ('deco-crown', 'decoration', 1500, 'epic'),
  ('layout-classic', 'layout', 0, 'common'), ('layout-left', 'layout', 300, 'common'), ('layout-poster', 'layout', 700, 'rare'),
  ('layout-notebook', 'layout', 700, 'rare'), ('layout-playful', 'layout', 700, 'rare'), ('layout-neon', 'layout', 900, 'epic'),
  ('fx-sparkle', 'effect', 1000, 'rare'), ('fx-snow', 'effect', 1000, 'rare'), ('fx-confetti', 'effect', 1500, 'epic'),
  ('badge-fresher', 'badge', 300, 'common'), ('badge-hype', 'badge', 400, 'common'), ('badge-snack', 'badge', 500, 'common'), ('badge-owl', 'badge', 500, 'common'),
  ('badge-star', 'badge', 600, 'rare'), ('badge-vibes', 'badge', 700, 'rare'), ('badge-brain', 'badge', 800, 'rare'), ('badge-rich', 'badge', 10000, 'legendary')
on conflict (slug) do nothing;

alter table public.points_transactions drop constraint if exists points_transactions_kind_check;
alter table public.points_transactions add constraint points_transactions_kind_check check (kind in
  ('game_award', 'campaign_award', 'gift_sent', 'gift_received', 'redemption', 'admin_adjustment', 'ad_view', 'game_retry', 'game_purchase',
   'game_speed', 'treasure', 'signup_bonus', 'daily_login', 'event_view', 'tour', 'reversal', 'referral', 'gallery', 'duo',
   'spread_give', 'spread_claim', 'spread_refund', 'banner_buy', 'style_buy'));

do $$ begin
  alter table public.profiles drop constraint if exists profiles_style_small;
  alter table public.profiles add constraint profiles_style_small check (pg_column_size(style) < 1200);
end $$;

-- Style purchases go to the Snacktic account, like every other spend.
create or replace function public.bank_delta(p_kind text, p_amount integer) returns integer
language sql immutable as $$
  select case
    when p_kind in ('redemption', 'game_retry', 'game_purchase', 'game_speed', 'banner_buy', 'style_buy', 'admin_adjustment') and p_amount < 0 then -p_amount
    when p_kind = 'reversal' then -p_amount
    else null end
$$;

-- The shop: what is on sale now, and what you own. Items the owner switched off are hidden unless you own them.
create or replace function public.style_shop_list() returns jsonb
language sql stable security definer set search_path = public
as $$
  select coalesce(jsonb_agg(jsonb_build_object('slug', s.slug, 'kind', s.kind, 'price', s.price, 'rarity', s.rarity,
           'left', case when s.stock is null then null else greatest(0, s.stock - s.sold) end,
           'owned', s.price = 0 or exists (select 1 from public.style_owned o where o.user_id = auth.uid() and o.slug = s.slug),
           'forSale', s.active and (s.stock is null or s.sold < s.stock)) order by s.kind, s.price, s.slug), '[]'::jsonb)
  from public.style_shop s
  where auth.uid() is not null
    and ((s.active and (s.stock is null or s.sold < s.stock)) or s.price = 0 or exists (select 1 from public.style_owned o where o.user_id = auth.uid() and o.slug = s.slug));
$$;

create or replace function public.buy_style(p_slug text) returns text
language plpgsql security definer set search_path = public
as $$
declare uid uuid := auth.uid(); s public.style_shop%rowtype; bal integer;
begin
  if uid is null then raise exception 'Sign in first'; end if;
  perform pg_advisory_xact_lock(hashtext(uid::text));
  select * into s from public.style_shop where slug = p_slug for update;
  if not found or not s.active then raise exception 'That item is not for sale right now'; end if;
  if s.stock is not null and s.sold >= s.stock then raise exception 'That item is sold out'; end if;
  if s.price = 0 or exists (select 1 from public.style_owned where user_id = uid and slug = p_slug) then raise exception 'You already have this'; end if;
  select coalesce(sum(amount), 0) into bal from public.points_transactions where user_id = uid;
  if bal < s.price then raise exception 'You need % points for this. You have %.', s.price, bal; end if;
  insert into public.points_transactions (user_id, amount, kind, note) values (uid, -s.price, 'style_buy', 'Bought a style item');
  insert into public.style_owned (user_id, slug) values (uid, p_slug);
  update public.style_shop set sold = sold + 1 where slug = p_slug;
  return p_slug;
end $$;

-- Put an item on (or take that kind off with a null slug). You must own it. A layout, theme and so on each have one place.
create or replace function public.equip_style(p_kind text, p_slug text) returns void
language plpgsql security definer set search_path = public
as $$
declare uid uuid := auth.uid(); k text; s public.style_shop%rowtype;
begin
  if uid is null then raise exception 'Sign in first'; end if;
  k := case p_kind when 'theme' then 'theme' when 'background' then 'bg' when 'frame' then 'frame' when 'decoration' then 'deco'
                   when 'layout' then 'layout' when 'effect' then 'fx' when 'badge' then 'pin' end;
  if k is null then raise exception 'Unknown kind'; end if;
  if p_slug is null then
    update public.profiles set style = style - k where id = uid;
    return;
  end if;
  select * into s from public.style_shop where slug = p_slug and kind = p_kind;
  if not found then raise exception 'Unknown item'; end if;
  if s.price > 0 and not exists (select 1 from public.style_owned where user_id = uid and slug = p_slug) then raise exception 'You do not have this yet'; end if;
  update public.profiles set style = jsonb_set(style, array[k], to_jsonb(case when p_kind = 'badge' then 'shop:' || p_slug else p_slug end)) where id = uid;
end $$;

-- Your own colour, once you have bought the "Your own colour" theme.
create or replace function public.set_custom_color(p_hex text) returns void
language plpgsql security definer set search_path = public
as $$
declare uid uuid := auth.uid();
begin
  if uid is null then raise exception 'Sign in first'; end if;
  if p_hex !~ '^#[0-9a-fA-F]{6}$' then raise exception 'Pick a colour'; end if;
  if not exists (select 1 from public.style_owned where user_id = uid and slug = 'theme-custom') then raise exception 'You do not have this yet'; end if;
  update public.profiles set style = jsonb_set(style, '{color}', to_jsonb(lower(p_hex))) where id = uid;
end $$;

-- The status line and a pinned earned badge are free and stay yours.
create or replace function public.set_my_status(p_status text) returns void
language plpgsql security definer set search_path = public
as $$
declare uid uuid := auth.uid(); t text := nullif(left(btrim(coalesce(p_status, '')), 60), '');
begin
  if uid is null then raise exception 'Sign in first'; end if;
  update public.profiles set style = case when t is null then style - 'status' else jsonb_set(style, '{status}', to_jsonb(t)) end where id = uid;
end $$;

create or replace function public.set_my_pin(p_pin text) returns void
language plpgsql security definer set search_path = public
as $$
declare uid uuid := auth.uid();
begin
  if uid is null then raise exception 'Sign in first'; end if;
  if p_pin is null or p_pin = '' then update public.profiles set style = style - 'pin' where id = uid; return; end if;
  if p_pin ~ '^shop:badge-[a-z0-9-]{2,30}$' then
    if not exists (select 1 from public.style_shop where slug = substr(p_pin, 6) and (price = 0 or exists (select 1 from public.style_owned o where o.user_id = uid and o.slug = substr(p_pin, 6)))) then raise exception 'You do not have this badge'; end if;
  elsif p_pin !~ '^(earned|special|gallery):[A-Za-z0-9_-]{1,60}$' then raise exception 'Unknown badge';
  end if;
  update public.profiles set style = jsonb_set(style, '{pin}', to_jsonb(p_pin)) where id = uid;
end $$;

-- The older style panel (update 181) saved free colour and font choices. Those now live in the shop, so this only keeps the status line.
create or replace function public.set_my_style(p_style jsonb) returns void
language plpgsql security definer set search_path = public
as $$
begin
  perform public.set_my_status(p_style ->> 'status');
end $$;

create or replace function public.owner_style_list() returns jsonb
language plpgsql stable security definer set search_path = public
as $$
begin
  if not coalesce(public.is_owner(), false) then raise exception 'Owner only'; end if;
  return (select coalesce(jsonb_agg(jsonb_build_object('slug', slug, 'kind', kind, 'price', price, 'rarity', rarity, 'stock', stock, 'sold', sold, 'active', active) order by kind, price, slug), '[]'::jsonb) from public.style_shop);
end $$;

create or replace function public.owner_set_style_item(p_slug text, p_price integer, p_stock integer, p_active boolean) returns void
language plpgsql security definer set search_path = public
as $$
begin
  if not coalesce(public.is_owner(), false) then raise exception 'Owner only'; end if;
  update public.style_shop set price = greatest(0, coalesce(p_price, 0)), stock = nullif(p_stock, 0), active = coalesce(p_active, false) where slug = p_slug;
end $$;

create or replace function public.owner_set_style_kind(p_kind text, p_active boolean) returns void
language plpgsql security definer set search_path = public
as $$
begin
  if not coalesce(public.is_owner(), false) then raise exception 'Owner only'; end if;
  update public.style_shop set active = coalesce(p_active, false) where kind = p_kind;
end $$;

revoke all on function public.style_shop_list(), public.buy_style(text), public.equip_style(text, text), public.set_custom_color(text),
  public.set_my_status(text), public.set_my_pin(text), public.set_my_style(jsonb), public.owner_style_list(),
  public.owner_set_style_item(text, integer, integer, boolean), public.owner_set_style_kind(text, boolean) from public, anon;
grant execute on function public.style_shop_list(), public.buy_style(text), public.equip_style(text, text), public.set_custom_color(text),
  public.set_my_status(text), public.set_my_pin(text), public.set_my_style(jsonb), public.owner_style_list(),
  public.owner_set_style_item(text, integer, integer, boolean), public.owner_set_style_kind(text, boolean) to authenticated;
notify pgrst, 'reload schema';
