-- ============================================================================
-- Update 047: tell the owner and admins when a student places an order.
-- Run once in the Supabase SQL Editor, after 046. Safe to run again. No data is changed.
--
-- What it does: when a student orders, one notification is added for every owner and admin (not editors).
-- The notification shows in their in-app bell, and the "push-messages" webhook (docs/PUSH_SETUP.md) sends it to their phone too.
--  * Physical items (Rewards store, Page X, Friend Points store): one notification per order, always.
--  * Digital items: one notification, then further digital purchases in the next 30 minutes only raise the count on it
--    ("4 new digital purchases"), so a rush does not flood phones. (Changing a row does not send a new phone message.)
-- A problem in here can never stop a student from ordering: every step swallows its own errors.
-- ============================================================================

create or replace function public.alert_staff_order(p_title text, p_body text)
returns void
language plpgsql security definer set search_path = public
as $$
begin
  insert into public.notifications (user_id, title, body, link)
    select id, left(p_title, 120), left(p_body, 400), '/admin'
    from public.profiles where role in ('owner', 'admin') and not coalesce(suspended, false);
exception when others then
  null;
end;
$$;
revoke all on function public.alert_staff_order(text, text) from public, anon, authenticated;

-- Rewards store and Page X delivery orders.
create or replace function public.trg_alert_redemption()
returns trigger
language plpgsql security definer set search_path = public
as $$
declare v_name text;
begin
  select username into v_name from public.profiles where id = new.user_id;
  perform public.alert_staff_order(
    'New order: ' || coalesce(new.reward_name, 'reward'),
    coalesce(v_name, 'A student') || ' ordered ' || coalesce(new.reward_name, 'a reward')
      || case when coalesce(new.delivery_location_name, '') <> '' then '. Deliver to ' || new.delivery_location_name else '' end
      || '. Open Orders in Admin.');
  return new;
exception when others then
  return new;
end;
$$;
drop trigger if exists alert_redemption on public.redemptions;
create trigger alert_redemption after insert on public.redemptions for each row execute function public.trg_alert_redemption();

-- Friend Points store orders.
create or replace function public.trg_alert_fp_order()
returns trigger
language plpgsql security definer set search_path = public
as $$
declare v_name text;
begin
  select username into v_name from public.profiles where id = new.user_id;
  perform public.alert_staff_order(
    'New Friend Points order: ' || new.product_name,
    coalesce(v_name, 'A student') || ' ordered ' || new.product_name
      || case when coalesce(new.delivery_location_name, '') <> '' then '. Deliver to ' || new.delivery_location_name else '' end
      || '. Open Orders in Admin.');
  return new;
exception when others then
  return new;
end;
$$;
drop trigger if exists alert_fp_order on public.fp_orders;
create trigger alert_fp_order after insert on public.fp_orders for each row execute function public.trg_alert_fp_order();

-- Digital purchases: grouped.
create or replace function public.trg_alert_digital()
returns trigger
language plpgsql security definer set search_path = public
as $$
declare
  v_name text;
  r record;
  v_open uuid;
  v_count integer;
begin
  select username into v_name from public.profiles where id = new.user_id;
  for r in select id from public.profiles where role in ('owner', 'admin') and not coalesce(suspended, false) loop
    select id, coalesce(nullif(substring(title from '^(\d+) new'), '')::integer, 1) into v_open, v_count
      from public.notifications
      where user_id = r.id and not is_read and created_at > now() - interval '30 minutes'
        and (title like 'New digital purchase%' or title like '% new digital purchases')
      order by created_at desc limit 1;
    if v_open is not null then
      update public.notifications set title = (v_count + 1) || ' new digital purchases', body = 'Open Orders in Admin to see them.' where id = v_open;
    else
      insert into public.notifications (user_id, title, body, link)
        values (r.id, 'New digital purchase: ' || left(new.title, 80), left(coalesce(v_name, 'A student') || ' bought ' || new.title, 380), '/admin');
    end if;
    v_open := null;
  end loop;
  return new;
exception when others then
  return new;
end;
$$;
drop trigger if exists alert_digital on public.digital_purchases;
create trigger alert_digital after insert on public.digital_purchases for each row execute function public.trg_alert_digital();
