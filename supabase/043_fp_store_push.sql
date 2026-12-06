-- ============================================================================
-- Update 040, database part (file 043): Friend Points store, "announce" instead of "release".
-- Run once in the Supabase SQL Editor, after 042. Safe to run again.
--
-- What changes:
--  * A new product is visible to students as soon as you save it. (Tick it off as unavailable to hide it.)
--  * Nothing is announced by itself. When you are ready, press "Send announcement" once: ONE notification goes to everyone,
--    covering every product added since the last announcement.
--  * The old "Release selected / Release all" function is removed (it was only added in 042, a day ago).
--  * Products you had added but not released yet become visible and wait for your next announcement. Products already
--    released count as announced. No product, order or point is deleted or changed.
-- ============================================================================

alter table public.fp_products add column if not exists announced_at timestamptz;

-- Products already released were announced when they were released.
update public.fp_products set announced_at = published_at where published_at is not null and announced_at is null;
-- Products still hidden become visible and wait for the next announcement.
update public.fp_products set published_at = now() where published_at is null and active;

-- New products are visible straight away (hide one with Available = off).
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
    insert into public.fp_products (name, description, image_path, fp_price, stock, active, published_at)
      values (left(trim(p_name), 80), left(coalesce(p_description, ''), 1000), nullif(p_image, ''), p_price, p_stock, coalesce(p_active, true), now()) returning id into v_id;
  else
    select * into v_old from public.fp_products where id = p_id for update;
    if not found then raise exception 'Product not found'; end if;
    update public.fp_products set name = left(trim(p_name), 80), description = left(coalesce(p_description, ''), 1000), image_path = nullif(p_image, ''),
      fp_price = p_price, stock = p_stock, active = coalesce(p_active, true), published_at = coalesce(published_at, now()) where id = p_id;
    if v_old.fp_price <> p_price or v_old.stock is distinct from p_stock then
      perform public.log_security_event('fp_product_changed', 'info', auth.uid(), jsonb_build_object('product', p_id, 'price_before', v_old.fp_price, 'price_after', p_price, 'stock_before', v_old.stock, 'stock_after', p_stock));
    end if;
  end if;
  return v_id;
end;
$$;
revoke all on function public.owner_save_fp_product(uuid, text, text, text, integer, integer, boolean) from public, anon;
grant execute on function public.owner_save_fp_product(uuid, text, text, text, integer, integer, boolean) to authenticated;

-- The list now says whether a product has been announced yet.
drop function if exists public.owner_fp_products();
create or replace function public.owner_fp_products()
returns table (id uuid, name text, description text, image_path text, fp_price integer, stock integer, active boolean, announced boolean, orders bigint)
language plpgsql security definer set search_path = public
as $$
begin
  if not public.is_owner() then raise exception 'Owner only'; end if;
  return query
    select p.id, p.name, p.description, p.image_path, p.fp_price, p.stock, p.active, (p.announced_at is not null),
           (select count(*) from public.fp_orders o where o.product_id = p.id and o.status <> 'cancelled')
    from public.fp_products p order by (p.announced_at is null) desc, p.created_at desc limit 500;
end;
$$;
revoke all on function public.owner_fp_products() from public, anon;
grant execute on function public.owner_fp_products() to authenticated;

-- One notification to everyone about every product added since the last announcement. Needs a live challenge (the store is
-- closed otherwise, so there is nothing to announce yet). Returns how many products it covered.
create or replace function public.owner_push_fp_announcement()
returns integer
language plpgsql security definer set search_path = public
as $$
declare
  v_n integer;
begin
  if not public.is_owner() then raise exception 'Owner only'; end if;
  if public.live_find_friend_id() is null then raise exception 'There is no live challenge, so the store is closed. Announce once it is running'; end if;
  select count(*) into v_n from public.fp_products where active and announced_at is null and published_at is not null and published_at <= now();
  if v_n = 0 then raise exception 'There is nothing new to announce'; end if;
  update public.fp_products set announced_at = now() where active and announced_at is null and published_at is not null and published_at <= now();
  perform public.log_security_event('fp_store_announcement', 'info', auth.uid(), jsonb_build_object('count', v_n));
  insert into public.notifications (user_id, title, body, link)
    select pr.id, 'New in the Friend Points store',
           case when v_n = 1 then '1 new product has landed. Take a look.' else v_n || ' new products have landed. Take a look.' end,
           '/fp-store'
    from public.profiles pr;
  return v_n;
end;
$$;
revoke all on function public.owner_push_fp_announcement() from public, anon;
grant execute on function public.owner_push_fp_announcement() to authenticated;

drop function if exists public.owner_release_fp_products(uuid[]);
