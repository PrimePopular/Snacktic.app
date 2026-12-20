-- 073: vendor accounts, step 1.
-- The owner marks an existing account as a vendor and links ads to it. A vendor gets their own screen: they accept the
-- partnership terms once, then see only the analytics of THEIR ads (views, people reached, taps). Vouchers and WhatsApp come next.
-- Run once in the Supabase SQL editor.

alter table public.profiles drop constraint if exists profiles_role_check;
alter table public.profiles add constraint profiles_role_check check (role in ('student', 'admin', 'owner', 'editor', 'vendor'));

create table if not exists public.vendors (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  business text not null check (length(business) between 1 and 80),
  whatsapp text not null default '' check (length(whatsapp) <= 30),
  terms_accepted_at timestamptz,
  created_at timestamptz not null default now()
);
alter table public.vendors enable row level security;
-- No policies: everything goes through the functions below.

alter table public.ads add column if not exists vendor_id uuid references public.profiles(id) on delete set null;

-- Owner: make an existing account a vendor. Admins, editors and the owner cannot be vendors (use a separate account).
create or replace function public.owner_make_vendor(p_email text, p_business text, p_whatsapp text default '')
returns text language plpgsql security definer set search_path = public as $$
declare v_id uuid; v_role text; v_name text;
begin
  if not coalesce(public.is_owner(), false) then raise exception 'Owner only'; end if;
  if coalesce(trim(p_business), '') = '' then raise exception 'Enter the business name'; end if;
  select u.id into v_id from auth.users u where lower(u.email) = lower(trim(p_email));
  if v_id is null then raise exception 'No account with that email. They need to sign up first.'; end if;
  select role, username into v_role, v_name from public.profiles where id = v_id;
  if v_role is null then raise exception 'No account with that email. They need to sign up first.'; end if;
  if v_role in ('owner', 'admin', 'editor') then raise exception 'That account is on the team. Use a separate account for the vendor.'; end if;
  update public.profiles set role = 'vendor' where id = v_id;
  insert into public.vendors (user_id, business, whatsapp) values (v_id, left(trim(p_business), 80), left(coalesce(trim(p_whatsapp), ''), 30))
  on conflict (user_id) do update set business = excluded.business, whatsapp = excluded.whatsapp;
  return v_name;
end $$;

create or replace function public.owner_remove_vendor(p_user uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not coalesce(public.is_owner(), false) then raise exception 'Owner only'; end if;
  update public.ads set vendor_id = null where vendor_id = p_user;
  delete from public.vendors where user_id = p_user;
  update public.profiles set role = 'student' where id = p_user and role = 'vendor';
end $$;

create or replace function public.owner_vendors() returns table (user_id uuid, username text, email text, business text, whatsapp text, terms_accepted_at timestamptz, ads jsonb)
language plpgsql stable security definer set search_path = public as $$
begin
  if not coalesce(public.is_owner(), false) then raise exception 'Owner only'; end if;
  return query
    select v.user_id, p.username, u.email::text, v.business, v.whatsapp, v.terms_accepted_at,
           coalesce((select jsonb_agg(jsonb_build_object('id', a.id, 'title', a.title)) from public.ads a where a.vendor_id = v.user_id), '[]'::jsonb)
    from public.vendors v join public.profiles p on p.id = v.user_id join auth.users u on u.id = v.user_id
    order by v.created_at desc;
end $$;

-- Link an ad to a vendor (or pass null to unlink).
create or replace function public.owner_set_ad_vendor(p_ad uuid, p_vendor uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not coalesce(public.is_owner(), false) then raise exception 'Owner only'; end if;
  if p_vendor is not null and not exists (select 1 from public.vendors where user_id = p_vendor) then raise exception 'That person is not a vendor'; end if;
  update public.ads set vendor_id = p_vendor where id = p_ad;
end $$;

create or replace function public.my_vendor() returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce((select jsonb_build_object('business', business, 'whatsapp', whatsapp, 'termsAccepted', terms_accepted_at is not null)
                   from public.vendors where user_id = auth.uid()), 'null'::jsonb)
$$;

create or replace function public.vendor_accept_terms() returns void
language sql security definer set search_path = public as $$
  update public.vendors set terms_accepted_at = coalesce(terms_accepted_at, now()) where user_id = auth.uid();
$$;

-- A vendor sees only their own ads, and only plain totals (never who saw them, never points paid).
create or replace function public.vendor_my_ads(p_days integer default 30)
returns table (ad_id uuid, title text, published boolean, ends_at timestamptz, impressions bigint, reach bigint, clicks bigint, unique_clicks bigint, ctr numeric)
language plpgsql stable security definer set search_path = public as $$
#variable_conflict use_column
declare v_from date := current_date - greatest(1, least(coalesce(p_days, 30), 365)) + 1;
begin
  if not exists (select 1 from public.vendors where user_id = auth.uid()) then raise exception 'Vendors only'; end if;
  return query
    select a.id, a.title, a.published, a.ends_at,
      coalesce((select sum(s.views) from public.ad_stats s where s.ad_id = a.id and s.day >= v_from), 0)::bigint,
      (select count(*) from public.ad_reach r where r.ad_id = a.id and r.first_seen >= v_from),
      coalesce((select sum(s.clicks) from public.ad_stats s where s.ad_id = a.id and s.day >= v_from), 0)::bigint,
      (select count(*) from public.ad_reach r where r.ad_id = a.id and r.clicked and r.first_seen >= v_from),
      case when coalesce((select sum(s.views) from public.ad_stats s where s.ad_id = a.id and s.day >= v_from), 0) = 0 then 0
           else round(100.0 * coalesce((select sum(s.clicks) from public.ad_stats s where s.ad_id = a.id and s.day >= v_from), 0)
                      / (select sum(s.views) from public.ad_stats s where s.ad_id = a.id and s.day >= v_from), 1) end
    from public.ads a where a.vendor_id = auth.uid() order by a.created_at desc;
end $$;

create or replace function public.vendor_ad_daily(p_ad uuid, p_days integer default 30)
returns table (day date, views bigint, clicks bigint)
language plpgsql stable security definer set search_path = public as $$
begin
  if not exists (select 1 from public.ads where id = p_ad and vendor_id = auth.uid()) then raise exception 'Not your ad'; end if;
  return query
    select s.day, s.views::bigint, s.clicks::bigint from public.ad_stats s
    where s.ad_id = p_ad and s.day >= current_date - greatest(1, least(coalesce(p_days, 30), 365)) + 1 order by s.day;
end $$;

revoke all on function public.owner_make_vendor(text, text, text), public.owner_remove_vendor(uuid), public.owner_vendors(),
  public.owner_set_ad_vendor(uuid, uuid), public.my_vendor(), public.vendor_accept_terms(), public.vendor_my_ads(integer), public.vendor_ad_daily(uuid, integer) from public, anon;
grant execute on function public.owner_make_vendor(text, text, text), public.owner_remove_vendor(uuid), public.owner_vendors(),
  public.owner_set_ad_vendor(uuid, uuid), public.my_vendor(), public.vendor_accept_terms(), public.vendor_my_ads(integer), public.vendor_ad_daily(uuid, integer) to authenticated;
notify pgrst, 'reload schema';
