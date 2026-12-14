-- 055: Anonymous nights, round two. Safe to run more than once. Run 054 first.
--  * Secret IDs are now permanent: one per account, never changes, never erased (only the OWNER can read the link).
--  * Pen names: optional, owned for good by one secret ID, nobody else can take it.
--  * Posts can be up to 2000 characters.
--  * The owner can boost the view count of chosen posts; it rises slowly by itself.
--  * A random device code is noted when someone signs in, so the owner can see accounts that share one phone (best effort: clearing the browser makes a new code).

alter table public.anon_posts drop constraint if exists anon_posts_body_check;
alter table public.anon_posts add constraint anon_posts_body_check check (char_length(body) between 10 and 2000);
alter table public.anon_posts add column if not exists pen_name text check (pen_name is null or char_length(pen_name) between 3 and 24);
alter table public.anon_posts add column if not exists boost_total integer not null default 0;
alter table public.anon_posts add column if not exists boost_start timestamptz;
alter table public.anon_posts add column if not exists boost_days numeric not null default 3;

alter table public.anon_secrets add column if not exists pen_name text check (pen_name is null or char_length(pen_name) between 3 and 24);
create unique index if not exists anon_secrets_user_unique on public.anon_secrets (user_id);
create unique index if not exists anon_secrets_pen_unique on public.anon_secrets (lower(pen_name)) where pen_name is not null;

create table if not exists public.account_devices (
  user_id uuid not null references auth.users (id) on delete cascade,
  device_id text not null check (char_length(device_id) between 8 and 64),
  first_seen timestamptz not null default now(),
  last_seen timestamptz not null default now(),
  primary key (user_id, device_id)
);
create index if not exists account_devices_device_idx on public.account_devices (device_id);
alter table public.account_devices enable row level security;
revoke all on public.account_devices from anon, authenticated;

-- Posts are erased after 7 days. Secret IDs are kept.
create or replace function public.anon_purge() returns void
language plpgsql security definer set search_path = public
as $$
begin
  delete from public.anon_posts where created_at < now() - interval '7 days';
end;
$$;

-- What a post's view count shows: real views plus the owner's boost, which grows slowly over boost_days.
create or replace function public.anon_shown_views(p_views integer, p_total integer, p_start timestamptz, p_days numeric) returns integer
language sql immutable
as $$
  select p_views + case
    when p_total <= 0 or p_start is null then 0
    else floor(p_total * power(least(1.0, greatest(0.0, extract(epoch from (now() - p_start)) / 86400.0 / greatest(p_days, 0.1))), 0.8))::integer
  end;
$$;

drop function if exists public.anon_feed(integer, timestamptz);
create or replace function public.anon_feed(p_limit integer default 40, p_before timestamptz default null)
returns table (id uuid, body text, views integer, created_at timestamptz, reported boolean, pen_name text)
language plpgsql security definer set search_path = public
as $$
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  perform public.anon_purge();
  if coalesce((select value from public.app_settings where key = 'anon_enabled'), '1') <> '1' then return; end if;
  return query
    select p.id, p.body, public.anon_shown_views(p.views, p.boost_total, p.boost_start, p.boost_days), p.created_at,
           exists (select 1 from public.anon_reports r where r.post_id = p.id and r.user_id = auth.uid()), p.pen_name
    from public.anon_posts p
    where p.status = 'live' and (p_before is null or p.created_at < p_before)
    order by p.created_at desc
    limit greatest(1, least(coalesce(p_limit, 40), 100));
end;
$$;

-- The pen name this account owns, if any.
create or replace function public.anon_my_pen_name() returns text
language sql stable security definer set search_path = public
as $$
  select pen_name from public.anon_secrets where user_id = auth.uid();
$$;

drop function if exists public.post_anonymous(text);
create or replace function public.post_anonymous(p_body text, p_pen_name text default null) returns uuid
language plpgsql security definer set search_path = public
as $$
declare
  v_body text := btrim(coalesce(p_body, ''));
  v_pen text := nullif(btrim(coalesce(p_pen_name, '')), '');
  v_secret text;
  v_owned text;
  v_id uuid;
  v_today_start timestamptz := (date_trunc('day', now() at time zone 'Africa/Lagos')) at time zone 'Africa/Lagos';
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  if (select suspended from public.profiles where id = auth.uid()) then raise exception 'Your account is suspended'; end if;
  if not public.anon_is_open() then raise exception 'Anonymous night is closed right now. It opens Friday at 9pm.'; end if;
  if char_length(v_body) < 10 then raise exception 'Write a little more (at least 10 characters)'; end if;
  if char_length(v_body) > 2000 then raise exception 'That is too long (2000 characters at most)'; end if;
  perform public.anon_purge();

  -- Every account has one secret ID for good.
  select secret_id, pen_name into v_secret, v_owned from public.anon_secrets where user_id = auth.uid();
  if v_secret is null then
    v_secret := substr(replace(gen_random_uuid()::text, '-', ''), 1, 12);
    insert into public.anon_secrets (secret_id, user_id) values (v_secret, auth.uid());
  end if;

  if v_pen is not null then
    if v_owned is not null and lower(v_owned) <> lower(v_pen) then raise exception 'Your pen name is %. It belongs to you for good.', v_owned; end if;
    if v_owned is null then
      if v_pen !~ '^[A-Za-z0-9][A-Za-z0-9 _-]{2,23}$' then raise exception 'A pen name is 3 to 24 letters, numbers, spaces, - or _'; end if;
      if lower(v_pen) ~ '(admin|owner|snacktic|moderator|staff|official)' then raise exception 'Please choose a different pen name'; end if;
      if exists (select 1 from public.anon_secrets where lower(pen_name) = lower(v_pen)) then raise exception 'That pen name is taken. Try another.'; end if;
      update public.anon_secrets set pen_name = v_pen where secret_id = v_secret;
    else
      v_pen := v_owned;
    end if;
  end if;

  if (select count(*) from public.anon_posts where secret_id = v_secret and created_at >= v_today_start) >= 3 then
    raise exception 'That is 3 posts for today. Come back tomorrow.';
  end if;
  update public.anon_secrets set last_seen = now() where secret_id = v_secret;

  insert into public.anon_posts (secret_id, body, pen_name) values (v_secret, v_body, v_pen) returning id into v_id;
  return v_id;
end;
$$;

-- ADMINS: posts with reports. The secret ID and the real (boosted) numbers are for the OWNER only.
drop function if exists public.admin_anon_list(integer);
create or replace function public.admin_anon_list(p_limit integer default 100)
returns table (id uuid, body text, views integer, created_at timestamptz, status text, reports bigint, secret_id text, pen_name text, boost_total integer, boost_days numeric, shown_views integer)
language plpgsql security definer set search_path = public
as $$
begin
  if not coalesce(public.is_admin(), false) then raise exception 'Admins only'; end if;
  perform public.anon_purge();
  return query
    select p.id, p.body, p.views, p.created_at, p.status,
           (select count(*) from public.anon_reports r where r.post_id = p.id),
           case when public.is_owner() then p.secret_id else null end,
           p.pen_name,
           case when public.is_owner() then p.boost_total else 0 end,
           case when public.is_owner() then p.boost_days else 0 end,
           public.anon_shown_views(p.views, p.boost_total, p.boost_start, p.boost_days)
    from public.anon_posts p
    order by (select count(*) from public.anon_reports r where r.post_id = p.id) desc, p.created_at desc
    limit greatest(1, least(coalesce(p_limit, 100), 300));
end;
$$;

-- OWNER ONLY: give a post extra views that appear slowly over some days. p_total 0 removes a boost.
create or replace function public.owner_anon_boost(p_id uuid, p_total integer, p_days numeric default 3) returns void
language plpgsql security definer set search_path = public
as $$
begin
  if not coalesce(public.is_owner(), false) then raise exception 'Owner only'; end if;
  update public.anon_posts
     set boost_total = greatest(0, least(coalesce(p_total, 0), 1000000)),
         boost_days = greatest(0.1, least(coalesce(p_days, 3), 30)),
         boost_start = case when coalesce(p_total, 0) > 0 then now() else null end
   where id = p_id;
end;
$$;

-- OWNER ONLY: who is behind each secret ID (permanent now).
drop function if exists public.owner_anon_links();
create or replace function public.owner_anon_links()
returns table (secret_id text, username text, pen_name text, last_seen timestamptz, posts bigint)
language plpgsql security definer set search_path = public
as $$
begin
  if not coalesce(public.is_owner(), false) then raise exception 'Owner only'; end if;
  return query
    select s.secret_id, pr.username, s.pen_name, s.last_seen, (select count(*) from public.anon_posts p where p.secret_id = s.secret_id)
    from public.anon_secrets s join public.profiles pr on pr.id = s.user_id
    order by s.last_seen desc;
end;
$$;

-- Every device code seen for the signed-in account.
create or replace function public.touch_device(p_device text) returns void
language plpgsql security definer set search_path = public
as $$
begin
  if auth.uid() is null or p_device is null or char_length(p_device) not between 8 and 64 then return; end if;
  insert into public.account_devices (user_id, device_id) values (auth.uid(), p_device)
  on conflict (user_id, device_id) do update set last_seen = now();
end;
$$;

-- OWNER ONLY: phones that more than one account has signed in on.
create or replace function public.owner_shared_devices()
returns table (device_code text, usernames text[], last_seen timestamptz)
language plpgsql security definer set search_path = public
as $$
begin
  if not coalesce(public.is_owner(), false) then raise exception 'Owner only'; end if;
  return query
    select left(d.device_id, 8), array_agg(distinct pr.username order by pr.username), max(d.last_seen)
    from public.account_devices d join public.profiles pr on pr.id = d.user_id
    group by d.device_id
    having count(distinct d.user_id) > 1
    order by max(d.last_seen) desc
    limit 200;
end;
$$;

revoke all on function public.anon_shown_views(integer, integer, timestamptz, numeric) from public, anon, authenticated;
revoke all on function public.anon_feed(integer, timestamptz), public.anon_my_pen_name(), public.post_anonymous(text, text), public.admin_anon_list(integer),
  public.owner_anon_boost(uuid, integer, numeric), public.owner_anon_links(), public.touch_device(text), public.owner_shared_devices() from public, anon;
grant execute on function public.anon_feed(integer, timestamptz), public.anon_my_pen_name(), public.post_anonymous(text, text), public.admin_anon_list(integer),
  public.owner_anon_boost(uuid, integer, numeric), public.owner_anon_links(), public.touch_device(text), public.owner_shared_devices() to authenticated;
