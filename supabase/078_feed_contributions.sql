-- 078: the feed, part 2: contributions. A "like" is a transfer of Crumb Points from the giver to the post. No points are created.
--  * Everyone sees only the post's total ("generated"). Nobody sees who gave.
--  * The giver can take a contribution back within 3 minutes. After that it is final.
--  * The poster can CLAIM the total once the post is 7 days old. They then have 14 more days to claim; after that the points go back to the givers.
--  * Regular students give 1 to 10 per tap (their own default is 2). Admins and the owner give any amount, from their own balance.
-- Run after 077. Safe to run twice.
alter table public.points_transactions drop constraint if exists points_transactions_kind_check;
alter table public.points_transactions add constraint points_transactions_kind_check check (kind in
  ('game_award', 'campaign_award', 'gift_sent', 'gift_received', 'redemption', 'admin_adjustment', 'ad_view', 'game_retry', 'game_purchase',
   'game_speed', 'treasure', 'signup_bonus', 'daily_login', 'event_view', 'tour', 'reversal', 'referral', 'gallery', 'duo',
   'spread_give', 'spread_claim', 'spread_refund'));

alter table public.feed_posts add column if not exists claimed_at timestamptz;
alter table public.feed_posts add column if not exists claimed_amount integer;
alter table public.feed_posts add column if not exists settled_at timestamptz;
alter table public.feed_settings add column if not exists max_tap integer not null default 10;
alter table public.feed_settings add column if not exists claim_after_days integer not null default 7;
alter table public.feed_settings add column if not exists claim_window_days integer not null default 14;

create table if not exists public.feed_contributions (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.feed_posts(id) on delete cascade,
  giver_id uuid not null references public.profiles(id) on delete cascade,
  amount integer not null check (amount > 0),
  created_at timestamptz not null default now(),
  undone_at timestamptz,
  refunded_at timestamptz
);
create index if not exists feed_contrib_post on public.feed_contributions (post_id) where undone_at is null;
create index if not exists feed_contrib_giver on public.feed_contributions (giver_id, post_id, created_at desc);
alter table public.feed_contributions enable row level security;   -- no direct access

create table if not exists public.feed_prefs (user_id uuid primary key references public.profiles(id) on delete cascade, tap_amount integer not null default 2 check (tap_amount > 0));
alter table public.feed_prefs enable row level security;

create or replace function public.feed_is_team() returns boolean language sql stable security definer set search_path = public
as $$ select coalesce(public.is_admin(), false) or coalesce(public.is_owner(), false) $$;

create or replace function public.feed_my_tap() returns integer
language plpgsql stable security definer set search_path = public
as $$
declare n integer; cap integer;
begin
  if auth.uid() is null then return 2; end if;
  select coalesce((select tap_amount from public.feed_prefs where user_id = auth.uid()), 2) into n;
  select max_tap into cap from public.feed_settings where id = 1;
  return case when public.feed_is_team() then n else least(n, coalesce(cap, 10)) end;
end;
$$;

create or replace function public.feed_set_tap(p_amount integer) returns integer
language plpgsql security definer set search_path = public
as $$
declare cap integer; n integer := coalesce(p_amount, 2);
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  select max_tap into cap from public.feed_settings where id = 1;
  if n < 1 then raise exception 'Give at least 1 point'; end if;
  if not public.feed_is_team() and n > coalesce(cap, 10) then raise exception 'The most you can give is % points at a time', cap; end if;
  insert into public.feed_prefs (user_id, tap_amount) values (auth.uid(), n)
    on conflict (user_id) do update set tap_amount = excluded.tap_amount;
  return n;
end;
$$;

-- Give points to a post. Returns the post's new total.
create or replace function public.feed_contribute(p_post uuid, p_amount integer default null) returns integer
language plpgsql security definer set search_path = public
as $$
declare uid uuid := auth.uid(); amt integer; cap integer; bal integer; author uuid; total integer;
begin
  if uid is null then raise exception 'Sign in first'; end if;
  if coalesce((select suspended from public.profiles where id = uid), false) then raise exception 'Your account is suspended'; end if;
  perform pg_advisory_xact_lock(hashtext(uid::text));
  select author_id into author from public.feed_posts where id = p_post and deleted_at is null and expires_at > now() and settled_at is null;
  if author is null then raise exception 'That post is not available'; end if;
  if author = uid then raise exception 'You cannot give points to your own post'; end if;
  amt := coalesce(p_amount, public.feed_my_tap());
  select max_tap into cap from public.feed_settings where id = 1;
  if amt < 1 then raise exception 'Give at least 1 point'; end if;
  if not public.feed_is_team() and amt > coalesce(cap, 10) then raise exception 'The most you can give is % points at a time', cap; end if;
  select coalesce(sum(amount), 0) into bal from public.points_transactions where user_id = uid;
  if bal < amt then raise exception 'You need % points for this. You have %.', amt, bal; end if;
  insert into public.feed_contributions (post_id, giver_id, amount) values (p_post, uid, amt);
  insert into public.points_transactions (user_id, amount, kind, note) values (uid, -amt, 'spread_give', 'Appreciated a post');
  select coalesce(sum(amount), 0) into total from public.feed_contributions where post_id = p_post and undone_at is null;
  return total;
end;
$$;

-- Take back your latest contribution on a post, within 3 minutes.
create or replace function public.feed_uncontribute(p_post uuid) returns integer
language plpgsql security definer set search_path = public
as $$
declare uid uuid := auth.uid(); c record; total integer;
begin
  if uid is null then raise exception 'Sign in first'; end if;
  perform pg_advisory_xact_lock(hashtext(uid::text));
  select * into c from public.feed_contributions
   where post_id = p_post and giver_id = uid and undone_at is null and refunded_at is null and created_at > now() - interval '3 minutes'
   order by created_at desc limit 1;
  if c.id is null then raise exception 'It is too late to take that back'; end if;
  update public.feed_contributions set undone_at = now() where id = c.id;
  insert into public.points_transactions (user_id, amount, kind, note) values (uid, c.amount, 'spread_refund', 'Took back a contribution');
  select coalesce(sum(amount), 0) into total from public.feed_contributions where post_id = p_post and undone_at is null;
  return total;
end;
$$;

-- The poster collects what their post received, once it is old enough.
create or replace function public.feed_claim(p_post uuid) returns integer
language plpgsql security definer set search_path = public
as $$
declare uid uuid := auth.uid(); p record; after_days integer; total integer;
begin
  if uid is null then raise exception 'Sign in first'; end if;
  select claim_after_days into after_days from public.feed_settings where id = 1;
  select * into p from public.feed_posts where id = p_post and author_id = uid and deleted_at is null for update;
  if p.id is null then raise exception 'That is not your post'; end if;
  if p.claimed_at is not null then raise exception 'Already claimed'; end if;
  if p.settled_at is not null then raise exception 'The claim time is over'; end if;
  if p.created_at > now() - make_interval(days => coalesce(after_days, 7)) then raise exception 'You can claim this when the post is % days old', coalesce(after_days, 7); end if;
  select coalesce(sum(amount), 0) into total from public.feed_contributions where post_id = p_post and undone_at is null;
  if total <= 0 then raise exception 'Nothing to claim yet'; end if;
  insert into public.points_transactions (user_id, amount, kind, note) values (uid, total, 'spread_claim', 'Claimed from a post');
  update public.feed_posts set claimed_at = now(), claimed_amount = total where id = p_post;
  return total;
end;
$$;

-- Gives back the points of one post to the people who gave them (unclaimed posts that are too old, or posts that were deleted).
create or replace function public.feed_refund_post(p_post uuid, p_note text) returns void
language plpgsql security definer set search_path = public
as $$
declare c record;
begin
  for c in select giver_id, sum(amount)::integer as amt from public.feed_contributions
            where post_id = p_post and undone_at is null and refunded_at is null group by giver_id loop
    insert into public.points_transactions (user_id, amount, kind, note) values (c.giver_id, c.amt, 'spread_refund', p_note);
  end loop;
  update public.feed_contributions set refunded_at = now() where post_id = p_post and undone_at is null and refunded_at is null;
end;
$$;

create or replace function public.feed_settle() returns integer
language plpgsql security definer set search_path = public
as $$
declare r record; n integer := 0; after_days integer; win integer;
begin
  if auth.uid() is null then return 0; end if;
  select claim_after_days, claim_window_days into after_days, win from public.feed_settings where id = 1;
  for r in select id from public.feed_posts
            where claimed_at is null and settled_at is null and deleted_at is null
              and created_at < now() - make_interval(days => coalesce(after_days, 7) + coalesce(win, 14))
            order by created_at limit 50 loop
    perform public.feed_refund_post(r.id, 'A post was not claimed in time');
    update public.feed_posts set settled_at = now() where id = r.id;
    n := n + 1;
  end loop;
  return n;
end;
$$;

create or replace function public.feed_delete_post(p_id uuid) returns void
language plpgsql security definer set search_path = public
as $$
declare done boolean := false;
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  update public.feed_posts set deleted_at = now()
   where id = p_id and deleted_at is null and (author_id = auth.uid() or public.feed_is_team())
   returning true into done;
  if coalesce(done, false) and not exists (select 1 from public.feed_posts where id = p_id and claimed_at is not null) then
    perform public.feed_refund_post(p_id, 'A post was deleted');
  end if;
end;
$$;

create or replace function public.owner_set_feed_rules(p_max_tap integer, p_claim_after integer, p_window integer) returns void
language plpgsql security definer set search_path = public
as $$
begin
  if not coalesce(public.is_owner(), false) then raise exception 'Owner only'; end if;
  update public.feed_settings set max_tap = greatest(1, least(coalesce(p_max_tap, 10), 1000)),
    claim_after_days = greatest(0, least(coalesce(p_claim_after, 7), 60)), claim_window_days = greatest(1, least(coalesce(p_window, 14), 60)) where id = 1;
end;
$$;

drop function if exists public.feed_list(integer, timestamptz);
create or replace function public.feed_list(p_limit integer default 20, p_before timestamptz default null)
returns table (id uuid, author_id uuid, username text, avatar_url text, body text, images text[], created_at timestamptz, edited boolean, mine boolean,
               show_views boolean, shown_views integer, generated integer, my_given integer, can_undo boolean, claim_amount integer, claimed boolean, claim_open boolean)
language plpgsql security definer set search_path = public
as $$
declare uid uuid := auth.uid(); floor_views integer; after_days integer;
begin
  if uid is null then raise exception 'Sign in first'; end if;
  select views_from, claim_after_days into floor_views, after_days from public.feed_settings s where s.id = 1;
  return query
    select p.id, p.author_id, coalesce(nullif(pr.username, ''), 'Student'), pr.avatar_url, p.body, p.images, p.created_at, p.edited_at is not null,
           p.author_id = uid, p.show_views,
           case
             when p.author_id = uid then public.anon_shown_views(p.views, p.boost_total, p.boost_start, p.boost_days)
             when not p.show_views then null
             when public.anon_shown_views(p.views, p.boost_total, p.boost_start, p.boost_days) < coalesce(floor_views, 0) then null
             else public.anon_shown_views(p.views, p.boost_total, p.boost_start, p.boost_days)
           end,
           (select coalesce(sum(c.amount), 0)::integer from public.feed_contributions c where c.post_id = p.id and c.undone_at is null),
           (select coalesce(sum(c.amount), 0)::integer from public.feed_contributions c where c.post_id = p.id and c.giver_id = uid and c.undone_at is null),
           exists (select 1 from public.feed_contributions c where c.post_id = p.id and c.giver_id = uid and c.undone_at is null and c.refunded_at is null and c.created_at > now() - interval '3 minutes'),
           case when p.author_id = uid then (select coalesce(sum(c.amount), 0)::integer from public.feed_contributions c where c.post_id = p.id and c.undone_at is null) else 0 end,
           p.claimed_at is not null,
           (p.author_id = uid and p.claimed_at is null and p.settled_at is null and p.created_at <= now() - make_interval(days => coalesce(after_days, 7)))
      from public.feed_posts p
      join public.profiles pr on pr.id = p.author_id
     where p.deleted_at is null and p.expires_at > now() and (p_before is null or p.created_at < p_before)
     order by p.created_at desc
     limit greatest(1, least(coalesce(p_limit, 20), 50));
end;
$$;

revoke all on function public.feed_is_team(), public.feed_my_tap(), public.feed_set_tap(integer), public.feed_contribute(uuid, integer), public.feed_uncontribute(uuid),
  public.feed_claim(uuid), public.feed_refund_post(uuid, text), public.feed_settle(), public.owner_set_feed_rules(integer, integer, integer),
  public.feed_list(integer, timestamptz), public.feed_delete_post(uuid) from public, anon;
grant execute on function public.feed_my_tap(), public.feed_set_tap(integer), public.feed_contribute(uuid, integer), public.feed_uncontribute(uuid),
  public.feed_claim(uuid), public.feed_settle(), public.owner_set_feed_rules(integer, integer, integer),
  public.feed_list(integer, timestamptz), public.feed_delete_post(uuid) to authenticated;

notify pgrst, 'reload schema';
