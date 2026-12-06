-- ============================================================================
-- Update 039, database part (file 042): the Friend Points Rewards Store.
-- Run once in the Supabase SQL Editor, after 041. Safe to run again.
--
-- How it works:
--  * The store is separate from the regular Rewards market. It is open only while a Find Your Friend challenge is live, and
--    products are bought with Friend Points (FP), never with Crumb Points.
--  * Products you add stay hidden until you press Release (all of them, or only the ones you pick). One release sends ONE
--    notification to everyone. Hidden products are never visible to students.
--  * Prices and stock are yours. A student can buy the same product only a limited number of times (default once), so one
--    person cannot empty a shelf.
--  * A purchase is an order delivered in school, like regular rewards. Admins mark it fulfilled. Only the owner can cancel:
--    if the challenge is still live the FP are given back, otherwise they have already expired and nothing is refunded.
--  * Sponsor slots (entrance, top banner, wide banners, boxed slots, footer) are pictures you upload, each with an optional
--    link. Snacktic is the default sponsor. An outside sponsor replaces every slot, and then nothing from Snacktic is shown
--    in the store. First version is pictures only; a video field is reserved on products and slots for later.
-- ============================================================================

create table if not exists public.fp_store_settings (
  id boolean primary key default true check (id),
  store_open boolean not null default true,
  sponsor_mode text not null default 'snacktic' check (sponsor_mode in ('snacktic', 'outside')),
  sponsor_name text not null default 'Snacktic' check (length(sponsor_name) between 1 and 60),
  primary_color text not null default '#d6402b' check (primary_color ~ '^#[0-9a-fA-F]{6}$'),
  accent_color text not null default '#ffb703' check (accent_color ~ '^#[0-9a-fA-F]{6}$'),
  new_hours integer not null default 48 check (new_hours between 1 and 168),
  limit_per_product integer not null default 1 check (limit_per_product between 1 and 100)
);
insert into public.fp_store_settings (id) values (true) on conflict (id) do nothing;
alter table public.fp_store_settings enable row level security;
revoke all on table public.fp_store_settings from anon, authenticated;

create table if not exists public.fp_products (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(name) between 1 and 80),
  description text not null default '' check (length(description) <= 1000),
  image_path text check (image_path is null or image_path ~ '^[0-9a-fA-F-]{36}\.(jpg|jpeg|png|webp)$'),
  video_url text check (video_url is null or video_url ~* '^https://'),   -- reserved for a later version, not shown yet
  fp_price integer not null check (fp_price between 1 and 100000),
  stock integer check (stock is null or stock >= 0),                       -- null = unlimited
  active boolean not null default true,
  published_at timestamptz,                                                -- null = hidden until released
  created_at timestamptz not null default now()
);
create index if not exists fp_products_published_idx on public.fp_products (published_at desc) where active;
alter table public.fp_products enable row level security;
revoke all on table public.fp_products from anon, authenticated;

create table if not exists public.fp_store_slots (
  id uuid primary key default gen_random_uuid(),
  slot text not null check (slot in ('entrance', 'top', 'wide', 'box', 'footer')),
  position integer not null default 0 check (position between 0 and 100),
  image_path text not null check (image_path ~ '^[0-9a-fA-F-]{36}\.(jpg|jpeg|png|webp)$'),
  video_url text check (video_url is null or video_url ~* '^https://'),
  link_url text check (link_url is null or link_url ~* '^https://'),
  caption text not null default '' check (length(caption) <= 80),
  active boolean not null default true
);
-- one entrance, one top banner, one footer; any number (up to 6) of wide banners and boxes
create unique index if not exists fp_store_slots_single on public.fp_store_slots (slot) where slot in ('entrance', 'top', 'footer');
alter table public.fp_store_slots enable row level security;
revoke all on table public.fp_store_slots from anon, authenticated;

create table if not exists public.fp_orders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  product_id uuid references public.fp_products (id) on delete set null,
  campaign_id uuid references public.campaigns (id) on delete set null,
  product_name text not null,
  fp_price integer not null,
  status text not null default 'pending' check (status in ('pending', 'fulfilled', 'cancelled')),
  delivery_location_id uuid references public.delivery_locations (id) on delete set null,
  delivery_location_name text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists fp_orders_user_idx on public.fp_orders (user_id, product_id);
create index if not exists fp_orders_status_idx on public.fp_orders (status, created_at desc);
alter table public.fp_orders enable row level security;
revoke all on table public.fp_orders from anon, authenticated;

-- ---------------------------------------------------------------------------
-- What a student sees. One call returns everything: the store is closed (no live challenge, or you closed it) or open with
-- its look, sponsor slots, released products, and the student's own FP.
-- ---------------------------------------------------------------------------
create or replace function public.fp_store_view()
returns jsonb
language plpgsql stable security definer set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  v_camp uuid := public.live_find_friend_id();
  s public.fp_store_settings%rowtype;
  c public.campaigns%rowtype;
  v_balance integer;
begin
  if v_user is null then return jsonb_build_object('open', false, 'reason', 'signin'); end if;
  select * into s from public.fp_store_settings where id;
  if v_camp is null or not s.store_open then return jsonb_build_object('open', false, 'reason', 'closed'); end if;
  select * into c from public.campaigns where id = v_camp;
  select coalesce(sum(amount), 0) into v_balance from public.fp_ledger where user_id = v_user and campaign_id = v_camp;

  return jsonb_build_object(
    'open', true,
    'campaign', jsonb_build_object('id', c.id, 'name', c.name, 'ends_at', c.ends_at),
    'balance', v_balance,
    'settings', jsonb_build_object('sponsor_mode', s.sponsor_mode, 'sponsor_name', s.sponsor_name, 'primary', s.primary_color, 'accent', s.accent_color, 'limit_per_product', s.limit_per_product),
    'slots', coalesce((select jsonb_agg(jsonb_build_object('id', x.id, 'slot', x.slot, 'image', x.image_path, 'link', x.link_url, 'caption', x.caption) order by x.position, x.id)
                       from public.fp_store_slots x where x.active), '[]'::jsonb),
    'products', coalesce((
      select jsonb_agg(jsonb_build_object(
          'id', p.id, 'name', p.name, 'description', p.description, 'image', p.image_path, 'price', p.fp_price,
          'sold_out', (p.stock is not null and p.stock <= 0),
          'left', case when p.stock is not null and p.stock between 1 and 5 then p.stock else null end,
          'is_new', p.published_at > now() - make_interval(hours => s.new_hours),
          'mine', (select count(*) from public.fp_orders o where o.user_id = v_user and o.product_id = p.id and o.campaign_id = v_camp and o.status <> 'cancelled')
        ) order by p.published_at desc, p.id)
      from (select * from public.fp_products where active and published_at is not null and published_at <= now() order by published_at desc limit 500) p
    ), '[]'::jsonb)
  );
end;
$$;
revoke all on function public.fp_store_view() from public, anon;
grant execute on function public.fp_store_view() to authenticated;

-- ---------------------------------------------------------------------------
-- Buying. The product row and the student row are locked, so two people cannot take the last one and one person cannot
-- spend the same FP twice.
-- ---------------------------------------------------------------------------
create or replace function public.fp_buy_product(p_product uuid, p_location uuid)
returns uuid
language plpgsql security definer set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  v_camp uuid := public.live_find_friend_id();
  s public.fp_store_settings%rowtype;
  p public.fp_products%rowtype;
  v_loc public.delivery_locations%rowtype;
  v_balance integer;
  v_order uuid;
begin
  if v_user is null then raise exception 'Sign in to buy this'; end if;
  if (select suspended from public.profiles where id = v_user) then raise exception 'Your account is suspended'; end if;
  select * into s from public.fp_store_settings where id;
  if v_camp is null or not s.store_open then raise exception 'The Friend Points store is closed right now'; end if;
  if coalesce((select phone from public.profiles where id = v_user), '') = '' then raise exception 'Add your WhatsApp number first'; end if;

  select * into v_loc from public.delivery_locations where id = p_location and active;
  if not found then raise exception 'Delivery is not available to that place'; end if;

  select * into p from public.fp_products where id = p_product and active and published_at is not null and published_at <= now() for update;
  if not found then raise exception 'That product is not available'; end if;
  if p.stock is not null and p.stock <= 0 then raise exception 'That product is sold out'; end if;

  perform 1 from public.profiles where id = v_user for update;
  if (select count(*) from public.fp_orders where user_id = v_user and product_id = p.id and campaign_id = v_camp and status <> 'cancelled') >= s.limit_per_product then
    raise exception 'You already have the most of this product allowed';
  end if;
  select coalesce(sum(amount), 0) into v_balance from public.fp_ledger where user_id = v_user and campaign_id = v_camp;
  if v_balance < p.fp_price then raise exception 'Not enough Friend Points'; end if;

  insert into public.fp_orders (user_id, product_id, campaign_id, product_name, fp_price, delivery_location_id, delivery_location_name)
    values (v_user, p.id, v_camp, p.name, p.fp_price, v_loc.id, v_loc.name) returning id into v_order;
  insert into public.fp_ledger (user_id, campaign_id, amount, kind, ref, note) values (v_user, v_camp, -p.fp_price, 'spend', v_order, left('Bought: ' || p.name, 200));
  if p.stock is not null then update public.fp_products set stock = stock - 1 where id = p.id; end if;
  return v_order;
end;
$$;
revoke all on function public.fp_buy_product(uuid, uuid) from public, anon;
grant execute on function public.fp_buy_product(uuid, uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Owner: products
-- ---------------------------------------------------------------------------
create or replace function public.owner_fp_products()
returns table (id uuid, name text, description text, image_path text, fp_price integer, stock integer, active boolean, published_at timestamptz, orders bigint)
language plpgsql security definer set search_path = public
as $$
begin
  if not public.is_owner() then raise exception 'Owner only'; end if;
  return query
    select p.id, p.name, p.description, p.image_path, p.fp_price, p.stock, p.active, p.published_at,
           (select count(*) from public.fp_orders o where o.product_id = p.id and o.status <> 'cancelled')
    from public.fp_products p order by (p.published_at is null) desc, p.published_at desc nulls first, p.created_at desc limit 500;
end;
$$;
revoke all on function public.owner_fp_products() from public, anon;
grant execute on function public.owner_fp_products() to authenticated;

-- New products start hidden. Changing the price or stock of a released product is allowed and goes in the security log.
create or replace function public.owner_save_fp_product(p_id uuid, p_name text, p_description text, p_image text, p_price integer, p_stock integer, p_active boolean)
returns uuid
language plpgsql security definer set search_path = public
as $$
declare
  v_id uuid := p_id;
  v_old public.fp_products%rowtype;
begin
  if not public.is_owner() then raise exception 'Owner only'; end if;
  if length(trim(coalesce(p_name, ''))) < 1 then raise exception 'Give the product a name'; end if;
  if p_price is null or p_price < 1 or p_price > 100000 then raise exception 'The price must be 1 to 100000 Friend Points'; end if;
  if p_stock is not null and p_stock < 0 then raise exception 'Stock cannot be negative'; end if;
  if p_id is null then
    insert into public.fp_products (name, description, image_path, fp_price, stock, active)
      values (left(trim(p_name), 80), left(coalesce(p_description, ''), 1000), nullif(p_image, ''), p_price, p_stock, coalesce(p_active, true)) returning id into v_id;
  else
    select * into v_old from public.fp_products where id = p_id for update;
    if not found then raise exception 'Product not found'; end if;
    update public.fp_products set name = left(trim(p_name), 80), description = left(coalesce(p_description, ''), 1000), image_path = nullif(p_image, ''),
      fp_price = p_price, stock = p_stock, active = coalesce(p_active, true) where id = p_id;
    if v_old.published_at is not null and (v_old.fp_price <> p_price or v_old.stock is distinct from p_stock) then
      perform public.log_security_event('fp_product_changed', 'info', auth.uid(), jsonb_build_object('product', p_id, 'price_before', v_old.fp_price, 'price_after', p_price, 'stock_before', v_old.stock, 'stock_after', p_stock));
    end if;
  end if;
  return v_id;
end;
$$;
revoke all on function public.owner_save_fp_product(uuid, text, text, text, integer, integer, boolean) from public, anon;
grant execute on function public.owner_save_fp_product(uuid, text, text, text, integer, integer, boolean) to authenticated;

create or replace function public.owner_delete_fp_product(p_id uuid)
returns void
language plpgsql security definer set search_path = public
as $$
begin
  if not public.is_owner() then raise exception 'Owner only'; end if;
  delete from public.fp_products where id = p_id;   -- orders keep the product name and price
end;
$$;
revoke all on function public.owner_delete_fp_product(uuid) from public, anon;
grant execute on function public.owner_delete_fp_product(uuid) to authenticated;

-- Release hidden products (all of them when no ids are given, otherwise only those). Sends ONE notification to everyone,
-- and only when a challenge is live (the store is closed otherwise). Returns how many were released.
create or replace function public.owner_release_fp_products(p_ids uuid[] default null)
returns integer
language plpgsql security definer set search_path = public
as $$
declare
  v_n integer;
begin
  if not public.is_owner() then raise exception 'Owner only'; end if;
  update public.fp_products set published_at = now()
    where active and published_at is null and (p_ids is null or cardinality(p_ids) = 0 or id = any (p_ids));
  get diagnostics v_n = row_count;
  if v_n = 0 then raise exception 'There is nothing waiting to be released'; end if;
  perform public.log_security_event('fp_store_release', 'info', auth.uid(), jsonb_build_object('count', v_n, 'selected', p_ids is not null and cardinality(p_ids) > 0));
  if public.live_find_friend_id() is not null then
    insert into public.notifications (user_id, title, body, link)
      select pr.id, 'New in the Friend Points store',
             case when v_n = 1 then '1 new product has launched. Open the store and have a look.' else v_n || ' new products have launched. Open the store and have a look.' end,
             '/fp-store'
      from public.profiles pr;
  end if;
  return v_n;
end;
$$;
revoke all on function public.owner_release_fp_products(uuid[]) from public, anon;
grant execute on function public.owner_release_fp_products(uuid[]) to authenticated;

-- ---------------------------------------------------------------------------
-- Owner: look, sponsor and slots
-- ---------------------------------------------------------------------------
create or replace function public.owner_get_fp_store_settings()
returns table (store_open boolean, sponsor_mode text, sponsor_name text, primary_color text, accent_color text, new_hours integer, limit_per_product integer)
language plpgsql security definer set search_path = public
as $$
begin
  if not public.is_owner() then raise exception 'Owner only'; end if;
  return query select s.store_open, s.sponsor_mode, s.sponsor_name, s.primary_color, s.accent_color, s.new_hours, s.limit_per_product from public.fp_store_settings s where s.id;
end;
$$;
revoke all on function public.owner_get_fp_store_settings() from public, anon;
grant execute on function public.owner_get_fp_store_settings() to authenticated;

create or replace function public.owner_set_fp_store_settings(p_open boolean, p_mode text, p_name text, p_primary text, p_accent text, p_new_hours integer, p_limit integer)
returns void
language plpgsql security definer set search_path = public
as $$
begin
  if not public.is_owner() then raise exception 'Owner only'; end if;
  if p_mode not in ('snacktic', 'outside') then raise exception 'Choose Snacktic or an outside sponsor'; end if;
  if length(trim(coalesce(p_name, ''))) < 1 or length(p_name) > 60 then raise exception 'The sponsor name must be 1 to 60 letters'; end if;
  if p_primary !~ '^#[0-9a-fA-F]{6}$' or p_accent !~ '^#[0-9a-fA-F]{6}$' then raise exception 'Colours must look like #d6402b'; end if;
  if p_new_hours is null or p_new_hours < 1 or p_new_hours > 168 then raise exception 'The NEW tag lasts 1 to 168 hours'; end if;
  if p_limit is null or p_limit < 1 or p_limit > 100 then raise exception 'Purchases per product must be 1 to 100'; end if;
  update public.fp_store_settings set store_open = coalesce(p_open, true), sponsor_mode = p_mode, sponsor_name = trim(p_name), primary_color = p_primary,
    accent_color = p_accent, new_hours = p_new_hours, limit_per_product = p_limit where id;
  perform public.log_security_event('fp_store_settings', 'info', auth.uid(), jsonb_build_object('open', coalesce(p_open, true), 'mode', p_mode, 'sponsor', trim(p_name), 'limit', p_limit));
end;
$$;
revoke all on function public.owner_set_fp_store_settings(boolean, text, text, text, text, integer, integer) from public, anon;
grant execute on function public.owner_set_fp_store_settings(boolean, text, text, text, text, integer, integer) to authenticated;

create or replace function public.owner_fp_slots()
returns table (id uuid, slot text, sort_pos integer, image_path text, link_url text, caption text, active boolean)
language plpgsql security definer set search_path = public
as $$
begin
  if not public.is_owner() then raise exception 'Owner only'; end if;
  return query select x.id, x.slot, x.position, x.image_path, x.link_url, x.caption, x.active from public.fp_store_slots x order by x.slot, x.position, x.id;
end;
$$;
revoke all on function public.owner_fp_slots() from public, anon;
grant execute on function public.owner_fp_slots() to authenticated;

-- Adds or changes a slot. Replacing the single-use slots (entrance, top, footer) just swaps the picture.
create or replace function public.owner_save_fp_slot(p_id uuid, p_slot text, p_position integer, p_image text, p_link text, p_caption text, p_active boolean)
returns uuid
language plpgsql security definer set search_path = public
as $$
declare
  v_id uuid := p_id;
begin
  if not public.is_owner() then raise exception 'Owner only'; end if;
  if p_slot not in ('entrance', 'top', 'wide', 'box', 'footer') then raise exception 'Unknown slot'; end if;
  if p_image is null or p_image !~ '^[0-9a-fA-F-]{36}\.(jpg|jpeg|png|webp)$' then raise exception 'Upload a picture first'; end if;
  if coalesce(p_link, '') <> '' and p_link !~* '^https://' then raise exception 'A link must start with https://'; end if;
  if p_id is null and p_slot in ('wide', 'box') and (select count(*) from public.fp_store_slots where slot = p_slot) >= 6 then raise exception 'You can have at most 6 of these'; end if;
  if p_id is null then
    if p_slot in ('entrance', 'top', 'footer') then
      delete from public.fp_store_slots where slot = p_slot;
    end if;
    insert into public.fp_store_slots (slot, position, image_path, link_url, caption, active)
      values (p_slot, coalesce(p_position, 0), p_image, nullif(trim(coalesce(p_link, '')), ''), left(coalesce(p_caption, ''), 80), coalesce(p_active, true)) returning id into v_id;
  else
    update public.fp_store_slots set position = coalesce(p_position, 0), image_path = p_image, link_url = nullif(trim(coalesce(p_link, '')), ''),
      caption = left(coalesce(p_caption, ''), 80), active = coalesce(p_active, true) where id = p_id and slot = p_slot;
    if not found then raise exception 'Slot not found'; end if;
  end if;
  return v_id;
end;
$$;
revoke all on function public.owner_save_fp_slot(uuid, text, integer, text, text, text, boolean) from public, anon;
grant execute on function public.owner_save_fp_slot(uuid, text, integer, text, text, text, boolean) to authenticated;

create or replace function public.owner_delete_fp_slot(p_id uuid)
returns void
language plpgsql security definer set search_path = public
as $$
begin
  if not public.is_owner() then raise exception 'Owner only'; end if;
  delete from public.fp_store_slots where id = p_id;
end;
$$;
revoke all on function public.owner_delete_fp_slot(uuid) from public, anon;
grant execute on function public.owner_delete_fp_slot(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Orders. Admins can see and fulfil. Only the owner can cancel: during the challenge the FP are given back and the product
-- goes back on the shelf; after it ends the FP have already expired, so nothing is refunded (the product is still restocked).
-- ---------------------------------------------------------------------------
create or replace function public.admin_list_fp_orders()
returns table (id uuid, username text, product_name text, fp_price integer, status text, created_at timestamptz, phone text, delivery_place text)
language plpgsql stable security definer set search_path = public
as $$
#variable_conflict use_column
begin
  if not public.is_admin() then raise exception 'Admins only'; end if;
  return query
    select o.id, p.username::text, o.product_name, o.fp_price, o.status, o.created_at, p.phone, o.delivery_location_name
    from public.fp_orders o join public.profiles p on p.id = o.user_id
    order by (o.status = 'pending') desc, o.created_at desc limit 300;
end;
$$;
revoke all on function public.admin_list_fp_orders() from public, anon;
grant execute on function public.admin_list_fp_orders() to authenticated;

create or replace function public.admin_set_fp_order_status(p_id uuid, p_status text)
returns text
language plpgsql security definer set search_path = public
as $$
declare
  o public.fp_orders%rowtype;
  v_refunded boolean := false;
begin
  if not public.is_admin() then raise exception 'Admins only'; end if;
  if p_status not in ('fulfilled', 'cancelled') then raise exception 'Status must be fulfilled or cancelled'; end if;
  if p_status = 'cancelled' and not public.is_owner() then raise exception 'Owner only'; end if;
  select * into o from public.fp_orders where id = p_id for update;
  if not found then raise exception 'Order not found'; end if;
  if o.status <> 'pending' then raise exception 'Only pending orders can be changed'; end if;
  update public.fp_orders set status = p_status, updated_at = now() where id = p_id;
  if p_status = 'cancelled' then
    if o.product_id is not null then update public.fp_products set stock = stock + 1 where id = o.product_id and stock is not null; end if;
    if o.campaign_id is not null and o.campaign_id = public.live_find_friend_id() then
      insert into public.fp_ledger (user_id, campaign_id, amount, kind, ref, note) values (o.user_id, o.campaign_id, o.fp_price, 'adjustment', o.id, 'Refund: order cancelled');
      v_refunded := true;
    end if;
    perform public.log_security_event('fp_order_cancelled', 'info', o.user_id, jsonb_build_object('order', p_id, 'fp', o.fp_price, 'refunded', v_refunded, 'by', auth.uid()));
  end if;
  return case when p_status = 'fulfilled' then 'fulfilled' when v_refunded then 'cancelled_refunded' else 'cancelled_no_refund' end;
end;
$$;
revoke all on function public.admin_set_fp_order_status(uuid, text) from public, anon;
grant execute on function public.admin_set_fp_order_status(uuid, text) to authenticated;
