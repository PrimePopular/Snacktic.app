-- Delivery confirmation for vendor vouchers.
-- Flow: student shows code -> vendor marks it USED -> vendor hands over the item and marks it DELIVERED
--       -> student confirms "I got it" (or "I did not get it", which goes to the owner).
alter table public.vouchers add column if not exists delivered_at timestamptz;
alter table public.vouchers add column if not exists confirmed_at timestamptz;
alter table public.vouchers add column if not exists problem_at timestamptz;

-- Vendor: the item was handed over. Only after the voucher was used, only for their own rewards.
create or replace function public.vendor_mark_delivered(p_code text) returns text
language plpgsql security definer set search_path = public as $$
declare m public.vouchers%rowtype;
begin
  if not exists (select 1 from public.vendors where user_id = auth.uid()) then raise exception 'Vendors only'; end if;
  select x.* into m from public.vouchers x join public.rewards r on r.id = x.reward_id
    where x.code = upper(trim(p_code)) and r.vendor_id = auth.uid() for update of x;
  if not found then raise exception 'No voucher with that code for your rewards'; end if;
  if m.used_at is null then raise exception 'Mark the voucher as used first'; end if;
  if m.delivered_at is not null then raise exception 'This one is already marked as delivered'; end if;
  update public.vouchers set delivered_at = now(), problem_at = null where id = m.id;
  return 'delivered';
end $$;

-- Student: confirm the item arrived, or say it did not.
create or replace function public.student_confirm_delivery(p_code text, p_got boolean) returns text
language plpgsql security definer set search_path = public as $$
declare m public.vouchers%rowtype;
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  select * into m from public.vouchers where code = upper(trim(p_code)) and user_id = auth.uid() for update;
  if not found then raise exception 'That voucher is not yours'; end if;
  if m.delivered_at is null then raise exception 'The vendor has not marked this as delivered yet'; end if;
  if m.confirmed_at is not null then return 'confirmed'; end if;
  if p_got then
    update public.vouchers set confirmed_at = now(), problem_at = null where id = m.id;
    return 'confirmed';
  end if;
  update public.vouchers set problem_at = now() where id = m.id;
  return 'problem';
end $$;

-- A student's own vouchers, now with the delivery steps.
drop function if exists public.my_vouchers();
create function public.my_vouchers() returns table (code text, title text, business text, whatsapp text, status text, expires_at timestamptz, bought_at timestamptz, delivered_at timestamptz)
language sql stable security definer set search_path = public as $$
  select m.code, r.name, v.business, v.whatsapp,
         case when m.confirmed_at is not null then 'confirmed' when m.problem_at is not null then 'problem' when m.delivered_at is not null then 'delivered'
              when m.used_at is not null then 'used' when m.expires_at < now() then 'expired' else 'unused' end,
         m.expires_at, m.created_at, m.delivered_at
  from public.vouchers m join public.rewards r on r.id = m.reward_id left join public.vendors v on v.user_id = r.vendor_id
  where m.user_id = auth.uid() order by m.created_at desc
$$;

-- Vendor: look up a code (now also says whether it was delivered).
drop function if exists public.vendor_check_voucher(text);
create function public.vendor_check_voucher(p_code text) returns table (code text, title text, discount text, username text, status text, expires_at timestamptz, used_at timestamptz, delivered_at timestamptz)
language plpgsql stable security definer set search_path = public as $$
begin
  if not exists (select 1 from public.vendors where user_id = auth.uid()) then raise exception 'Vendors only'; end if;
  return query
    select m.code, r.name, ''::text, p.username,
           case when m.delivered_at is not null then 'delivered' when m.used_at is not null then 'used' when m.expires_at < now() then 'expired' else 'valid' end,
           m.expires_at, m.used_at, m.delivered_at
    from public.vouchers m join public.rewards r on r.id = m.reward_id join public.profiles p on p.id = m.user_id
    where m.code = upper(trim(p_code)) and r.vendor_id = auth.uid();
  if not found then raise exception 'No voucher with that code for your rewards'; end if;
end $$;

-- Vendor: per reward, how many are waiting to be handed over, delivered, confirmed by the student, or reported as not received.
create or replace function public.vendor_delivery_summary() returns table (reward_id uuid, title text, waiting bigint, delivered bigint, confirmed bigint, problems bigint)
language plpgsql stable security definer set search_path = public as $$
begin
  if not exists (select 1 from public.vendors where user_id = auth.uid()) then raise exception 'Vendors only'; end if;
  return query
    select r.id, r.name,
           count(*) filter (where x.used_at is not null and x.delivered_at is null),
           count(*) filter (where x.delivered_at is not null and x.confirmed_at is null and x.problem_at is null),
           count(*) filter (where x.confirmed_at is not null),
           count(*) filter (where x.problem_at is not null)
    from public.rewards r left join public.vouchers x on x.reward_id = r.id
    where r.vendor_id = auth.uid() group by r.id, r.name, r.created_at order by r.created_at desc;
end $$;

-- Owner: students who say they did not get what the vendor marked as delivered.
create or replace function public.owner_delivery_problems() returns table (code text, reward text, business text, whatsapp text, username text, delivered_at timestamptz, problem_at timestamptz)
language plpgsql stable security definer set search_path = public as $$
begin
  if not coalesce(public.is_owner(), false) then raise exception 'Owner only'; end if;
  return query
    select m.code, r.name, v.business, v.whatsapp, p.username, m.delivered_at, m.problem_at
    from public.vouchers m join public.rewards r on r.id = m.reward_id left join public.vendors v on v.user_id = r.vendor_id join public.profiles p on p.id = m.user_id
    where m.problem_at is not null and m.confirmed_at is null order by m.problem_at;
end $$;

revoke all on function public.vendor_mark_delivered(text), public.student_confirm_delivery(text, boolean), public.my_vouchers(), public.vendor_check_voucher(text),
  public.vendor_delivery_summary(), public.owner_delivery_problems() from public, anon;
grant execute on function public.vendor_mark_delivered(text), public.student_confirm_delivery(text, boolean), public.my_vouchers(), public.vendor_check_voucher(text),
  public.vendor_delivery_summary(), public.owner_delivery_problems() to authenticated;
notify pgrst, 'reload schema';
