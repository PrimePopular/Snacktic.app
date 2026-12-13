-- 052: community links editable in admin + a reason message when an order is cancelled and refunded.
-- Safe to run more than once.

-- 1) Community links (WhatsApp community, Instagram, TikTok...) shown on the About page.
create table if not exists public.community_links (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 60),
  url text not null check (url ~* '^https://' and char_length(url) <= 300),
  note text not null default '' check (char_length(note) <= 160),
  sort integer not null default 0,
  active boolean not null default true,
  created_at timestamptz not null default now()
);
alter table public.community_links enable row level security;

drop policy if exists community_links_read on public.community_links;
create policy community_links_read on public.community_links for select to anon, authenticated
  using (active or public.is_owner());
drop policy if exists community_links_owner_write on public.community_links;
create policy community_links_owner_write on public.community_links for all to authenticated
  using (public.is_owner()) with check (public.is_owner());
grant select on public.community_links to anon, authenticated;
grant insert, update, delete on public.community_links to authenticated;

-- 2) Cancelling an order now carries a reason. The student gets a notification saying why they were refunded.
drop function if exists public.admin_set_redemption_status(uuid, text);
create or replace function public.admin_set_redemption_status(p_id uuid, p_status text, p_reason text default null)
returns void
language plpgsql security definer set search_path = public
as $$
declare
  v_row public.redemptions%rowtype;
  v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
begin
  if not public.is_admin() then raise exception 'Admins only'; end if;
  if p_status not in ('fulfilled', 'cancelled') then raise exception 'Status must be fulfilled or cancelled'; end if;
  if p_status = 'cancelled' and not public.is_owner() then raise exception 'Owner only'; end if;

  select * into v_row from public.redemptions where id = p_id for update;
  if not found then raise exception 'Redemption not found'; end if;
  if v_row.status <> 'pending' then raise exception 'Only pending redemptions can be changed'; end if;

  update public.redemptions set status = p_status, updated_at = now() where id = p_id;
  if p_status = 'cancelled' then
    insert into public.points_transactions (user_id, amount, kind, note)
      values (v_row.user_id, v_row.points_cost, 'admin_adjustment', 'Refund: redemption cancelled');
    update public.rewards set stock = stock + 1 where id = v_row.reward_id and stock is not null;
    insert into public.notifications (user_id, title, body, link)
      values (
        v_row.user_id,
        'Order cancelled, points refunded',
        left('Your ' || v_row.points_cost || ' Crumb Points are back in your balance.' ||
             case when v_reason is null then '' else ' Reason: ' || v_reason end, 400),
        '/rewards'
      );
  end if;
end;
$$;
revoke all on function public.admin_set_redemption_status(uuid, text, text) from public, anon;
grant execute on function public.admin_set_redemption_status(uuid, text, text) to authenticated;
