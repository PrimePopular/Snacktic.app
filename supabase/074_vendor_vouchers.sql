-- 074: vendor offers and student vouchers (vendor accounts, step 2).
-- The owner creates an offer for a vendor (for example "20% off any pizza"). A student taps "Get voucher" and receives ONE unique code
-- for that offer. The student shows the code to the vendor (or sends it on WhatsApp); the vendor checks it on their own screen and
-- marks it used. Snacktic never handles the money. Run once in the Supabase SQL editor (after 073).

create table if not exists public.vendor_offers (
  id uuid primary key default gen_random_uuid(),
  vendor_id uuid not null references public.vendors(user_id) on delete cascade,
  title text not null check (length(title) between 1 and 80),
  details text not null default '' check (length(details) <= 400),
  discount text not null default '' check (length(discount) <= 30),
  ends_at timestamptz,
  max_vouchers integer check (max_vouchers is null or max_vouchers > 0),
  active boolean not null default true,
  created_at timestamptz not null default now()
);
create table if not exists public.vouchers (
  id uuid primary key default gen_random_uuid(),
  offer_id uuid not null references public.vendor_offers(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  code text not null unique,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  used_at timestamptz,
  unique (offer_id, user_id)
);
alter table public.vendor_offers enable row level security;
alter table public.vouchers enable row level security;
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

-- Owner: offers
create or replace function public.owner_save_offer(p_vendor uuid, p_title text, p_details text, p_discount text, p_ends timestamptz, p_max integer)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_id uuid;
begin
  if not coalesce(public.is_owner(), false) then raise exception 'Owner only'; end if;
  if not exists (select 1 from public.vendors where user_id = p_vendor) then raise exception 'That person is not a vendor'; end if;
  insert into public.vendor_offers (vendor_id, title, details, discount, ends_at, max_vouchers)
  values (p_vendor, left(trim(p_title), 80), left(coalesce(p_details, ''), 400), left(coalesce(p_discount, ''), 30), p_ends, nullif(p_max, 0))
  returning id into v_id;
  return v_id;
end $$;

create or replace function public.owner_set_offer_active(p_offer uuid, p_active boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not coalesce(public.is_owner(), false) then raise exception 'Owner only'; end if;
  update public.vendor_offers set active = p_active where id = p_offer;
end $$;

create or replace function public.owner_offers() returns table (offer_id uuid, vendor_id uuid, business text, title text, discount text, ends_at timestamptz, active boolean, claimed bigint, used bigint)
language plpgsql stable security definer set search_path = public as $$
begin
  if not coalesce(public.is_owner(), false) then raise exception 'Owner only'; end if;
  return query
    select o.id, o.vendor_id, v.business, o.title, o.discount, o.ends_at, o.active,
           (select count(*) from public.vouchers x where x.offer_id = o.id),
           (select count(*) from public.vouchers x where x.offer_id = o.id and x.used_at is not null)
    from public.vendor_offers o join public.vendors v on v.user_id = o.vendor_id order by o.created_at desc;
end $$;

-- Students: the deals they can take now, with their own code if they already took it.
create or replace function public.list_offers() returns table (offer_id uuid, business text, title text, details text, discount text, ends_at timestamptz, spots_left bigint, my_code text, my_status text)
language sql stable security definer set search_path = public as $$
  select o.id, v.business, o.title, o.details, o.discount, o.ends_at,
         case when o.max_vouchers is null then null else greatest(o.max_vouchers - (select count(*) from public.vouchers x where x.offer_id = o.id), 0) end,
         m.code,
         case when m.id is null then null when m.used_at is not null then 'used' when m.expires_at < now() then 'expired' else 'unused' end
  from public.vendor_offers o
  join public.vendors v on v.user_id = o.vendor_id
  left join public.vouchers m on m.offer_id = o.id and m.user_id = auth.uid()
  where auth.uid() is not null and o.active and (o.ends_at is null or o.ends_at > now() or m.id is not null)
    and (o.max_vouchers is null or m.id is not null or (select count(*) from public.vouchers x where x.offer_id = o.id) < o.max_vouchers)
  order by o.created_at desc
$$;

-- Take a voucher: one per person per offer. Asking again returns the same code.
create or replace function public.claim_voucher(p_offer uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_user uuid := auth.uid(); o public.vendor_offers%rowtype; v_biz text; v_wa text; v_role text; v_code text; v_exp timestamptz; v_taken bigint;
begin
  if v_user is null then raise exception 'Sign in to get a voucher'; end if;
  select role into v_role from public.profiles where id = v_user;
  if v_role = 'vendor' then raise exception 'Vendor accounts cannot take vouchers'; end if;
  select * into o from public.vendor_offers where id = p_offer and active;
  if not found then raise exception 'This offer is not available'; end if;
  select business, whatsapp into v_biz, v_wa from public.vendors where user_id = o.vendor_id;
  select code, expires_at into v_code, v_exp from public.vouchers where offer_id = p_offer and user_id = v_user;
  if v_code is null then
    if o.ends_at is not null and o.ends_at <= now() then raise exception 'This offer has ended'; end if;
    select count(*) into v_taken from public.vouchers where offer_id = p_offer;
    if o.max_vouchers is not null and v_taken >= o.max_vouchers then raise exception 'All the vouchers for this offer have been taken'; end if;
    v_exp := least(coalesce(o.ends_at, now() + interval '14 days'), now() + interval '14 days');
    v_code := public.make_voucher_code();
    insert into public.vouchers (offer_id, user_id, code, expires_at) values (p_offer, v_user, v_code, v_exp);
  end if;
  return jsonb_build_object('code', v_code, 'business', v_biz, 'whatsapp', v_wa, 'title', o.title, 'discount', o.discount, 'expiresAt', v_exp);
end $$;

-- Vendor: their offers with how many vouchers were taken and used.
create or replace function public.vendor_my_offers() returns table (offer_id uuid, title text, discount text, ends_at timestamptz, active boolean, claimed bigint, used bigint)
language plpgsql stable security definer set search_path = public as $$
begin
  if not exists (select 1 from public.vendors where user_id = auth.uid()) then raise exception 'Vendors only'; end if;
  return query
    select o.id, o.title, o.discount, o.ends_at, o.active,
           (select count(*) from public.vouchers x where x.offer_id = o.id),
           (select count(*) from public.vouchers x where x.offer_id = o.id and x.used_at is not null)
    from public.vendor_offers o where o.vendor_id = auth.uid() order by o.created_at desc;
end $$;

-- Vendor: look a code up. Only codes for THEIR offers; anything else answers the same way.
create or replace function public.vendor_check_voucher(p_code text) returns table (code text, title text, discount text, username text, status text, expires_at timestamptz, used_at timestamptz)
language plpgsql stable security definer set search_path = public as $$
begin
  if not exists (select 1 from public.vendors where user_id = auth.uid()) then raise exception 'Vendors only'; end if;
  return query
    select m.code, o.title, o.discount, p.username,
           case when m.used_at is not null then 'used' when m.expires_at < now() then 'expired' else 'valid' end,
           m.expires_at, m.used_at
    from public.vouchers m join public.vendor_offers o on o.id = m.offer_id join public.profiles p on p.id = m.user_id
    where m.code = upper(trim(p_code)) and o.vendor_id = auth.uid();
  if not found then raise exception 'No voucher with that code for your offers'; end if;
end $$;

create or replace function public.vendor_redeem_voucher(p_code text) returns text
language plpgsql security definer set search_path = public as $$
declare m public.vouchers%rowtype;
begin
  if not exists (select 1 from public.vendors where user_id = auth.uid()) then raise exception 'Vendors only'; end if;
  select x.* into m from public.vouchers x join public.vendor_offers o on o.id = x.offer_id
    where x.code = upper(trim(p_code)) and o.vendor_id = auth.uid() for update of x;
  if not found then raise exception 'No voucher with that code for your offers'; end if;
  if m.used_at is not null then raise exception 'This voucher was already used'; end if;
  if m.expires_at < now() then raise exception 'This voucher has expired'; end if;
  update public.vouchers set used_at = now() where id = m.id;
  return 'used';
end $$;

revoke all on function public.owner_save_offer(uuid, text, text, text, timestamptz, integer), public.owner_set_offer_active(uuid, boolean), public.owner_offers(),
  public.list_offers(), public.claim_voucher(uuid), public.vendor_my_offers(), public.vendor_check_voucher(text), public.vendor_redeem_voucher(text), public.make_voucher_code() from public, anon;
grant execute on function public.owner_save_offer(uuid, text, text, text, timestamptz, integer), public.owner_set_offer_active(uuid, boolean), public.owner_offers(),
  public.list_offers(), public.claim_voucher(uuid), public.vendor_my_offers(), public.vendor_check_voucher(text), public.vendor_redeem_voucher(text) to authenticated;
notify pgrst, 'reload schema';
