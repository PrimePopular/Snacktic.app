-- 054: Anonymous nights (a separate anonymous feed). Safe to run more than once.
--
-- How the privacy works:
--  * A post stores a random SECRET ID, never the account.
--  * Which account owns a secret ID is kept in a private table that only the OWNER can read, and a row is erased 3 days after
--    that account last posted. After that, nobody can tell who wrote a post (including you). Download the list before then.
--  * Posts vanish after 7 days.
--  * Students only ever see the text and a view count. No likes, no comments.

create table if not exists public.anon_posts (
  id uuid primary key default gen_random_uuid(),
  secret_id text not null,
  body text not null check (char_length(body) between 10 and 1000),
  status text not null default 'live' check (status in ('live', 'hidden')),
  views integer not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists anon_posts_created_idx on public.anon_posts (created_at desc);
create index if not exists anon_posts_secret_idx on public.anon_posts (secret_id, created_at);

create table if not exists public.anon_secrets (
  secret_id text primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  last_seen timestamptz not null default now()
);
create index if not exists anon_secrets_user_idx on public.anon_secrets (user_id);

create table if not exists public.anon_reports (
  post_id uuid not null references public.anon_posts (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (post_id, user_id)
);

-- Nobody reads or writes these tables directly. Everything goes through the functions below.
alter table public.anon_posts enable row level security;
alter table public.anon_secrets enable row level security;
alter table public.anon_reports enable row level security;
revoke all on public.anon_posts, public.anon_secrets, public.anon_reports from anon, authenticated;

-- Is the feed open for posting? Friday 9pm to Sunday night (Lagos time). The owner can switch it off or force it open (settings anon_enabled, anon_force_open).
create or replace function public.anon_is_open() returns boolean
language sql stable security definer set search_path = public
as $$
  select coalesce((select value from public.app_settings where key = 'anon_enabled'), '1') = '1'
    and (
      coalesce((select value from public.app_settings where key = 'anon_force_open'), '0') = '1'
      or extract(dow from (now() at time zone 'Africa/Lagos')) in (0, 6)
      or (extract(dow from (now() at time zone 'Africa/Lagos')) = 5 and extract(hour from (now() at time zone 'Africa/Lagos')) >= 21)
    );
$$;

create or replace function public.anon_status() returns jsonb
language sql stable security definer set search_path = public
as $$
  select jsonb_build_object(
    'enabled', coalesce((select value from public.app_settings where key = 'anon_enabled'), '1') = '1',
    'open', public.anon_is_open()
  );
$$;

-- Housekeeping, run whenever the feed is read: posts older than 7 days go, and so do links older than 3 days.
create or replace function public.anon_purge() returns void
language plpgsql security definer set search_path = public
as $$
begin
  delete from public.anon_posts where created_at < now() - interval '7 days';
  delete from public.anon_secrets where last_seen < now() - interval '3 days';
end;
$$;

-- The feed students read. Newest first. Hidden posts are left out.
create or replace function public.anon_feed(p_limit integer default 40, p_before timestamptz default null)
returns table (id uuid, body text, views integer, created_at timestamptz, reported boolean)
language plpgsql security definer set search_path = public
as $$
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  perform public.anon_purge();
  if coalesce((select value from public.app_settings where key = 'anon_enabled'), '1') <> '1' then return; end if;
  return query
    select p.id, p.body, p.views, p.created_at,
           exists (select 1 from public.anon_reports r where r.post_id = p.id and r.user_id = auth.uid())
    from public.anon_posts p
    where p.status = 'live' and (p_before is null or p.created_at < p_before)
    order by p.created_at desc
    limit greatest(1, least(coalesce(p_limit, 40), 100));
end;
$$;

-- Count a view for posts that were on someone's screen.
create or replace function public.anon_record_views(p_ids uuid[]) returns void
language plpgsql security definer set search_path = public
as $$
begin
  if auth.uid() is null then return; end if;
  update public.anon_posts set views = views + 1 where id = any (p_ids[1:50]) and status = 'live';
end;
$$;

-- Post. Open nights only, 10 to 1000 characters, up to 3 posts a day per person.
create or replace function public.post_anonymous(p_body text) returns uuid
language plpgsql security definer set search_path = public
as $$
declare
  v_body text := btrim(coalesce(p_body, ''));
  v_secret text;
  v_id uuid;
  v_today_start timestamptz := (date_trunc('day', now() at time zone 'Africa/Lagos')) at time zone 'Africa/Lagos';
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  if (select suspended from public.profiles where id = auth.uid()) then raise exception 'Your account is suspended'; end if;
  if not public.anon_is_open() then raise exception 'Anonymous night is closed right now. It opens Friday at 9pm.'; end if;
  if char_length(v_body) < 10 then raise exception 'Write a little more (at least 10 characters)'; end if;
  if char_length(v_body) > 1000 then raise exception 'That is too long (1000 characters at most)'; end if;
  perform public.anon_purge();

  -- This person's secret ID. It stays the same while they keep posting, and is forgotten 3 days after their last post.
  select secret_id into v_secret from public.anon_secrets where user_id = auth.uid() and last_seen > now() - interval '3 days' limit 1;
  if v_secret is null then
    delete from public.anon_secrets where user_id = auth.uid();
    v_secret := substr(replace(gen_random_uuid()::text, '-', ''), 1, 12);
    insert into public.anon_secrets (secret_id, user_id) values (v_secret, auth.uid());
  end if;
  if (select count(*) from public.anon_posts where secret_id = v_secret and created_at >= v_today_start) >= 3 then
    raise exception 'That is 3 posts for today. Come back tomorrow.';
  end if;
  update public.anon_secrets set last_seen = now() where secret_id = v_secret;

  insert into public.anon_posts (secret_id, body) values (v_secret, v_body) returning id into v_id;
  return v_id;
end;
$$;

-- Report a post. Five different reports hide it until an admin looks.
create or replace function public.anon_report(p_post uuid) returns void
language plpgsql security definer set search_path = public
as $$
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  insert into public.anon_reports (post_id, user_id) values (p_post, auth.uid()) on conflict do nothing;
  if (select count(*) from public.anon_reports where post_id = p_post) >= 5 then
    update public.anon_posts set status = 'hidden' where id = p_post;
  end if;
end;
$$;

-- ADMINS: every post with its report count. The secret ID is shown to the OWNER only.
create or replace function public.admin_anon_list(p_limit integer default 100)
returns table (id uuid, body text, views integer, created_at timestamptz, status text, reports bigint, secret_id text)
language plpgsql security definer set search_path = public
as $$
begin
  if not coalesce(public.is_admin(), false) then raise exception 'Admins only'; end if;
  perform public.anon_purge();
  return query
    select p.id, p.body, p.views, p.created_at, p.status,
           (select count(*) from public.anon_reports r where r.post_id = p.id),
           case when public.is_owner() then p.secret_id else null end
    from public.anon_posts p
    order by (select count(*) from public.anon_reports r where r.post_id = p.id) desc, p.created_at desc
    limit greatest(1, least(coalesce(p_limit, 100), 300));
end;
$$;

create or replace function public.admin_anon_delete(p_id uuid) returns void
language plpgsql security definer set search_path = public
as $$
begin
  if not coalesce(public.is_admin(), false) then raise exception 'Admins only'; end if;
  delete from public.anon_posts where id = p_id;
end;
$$;

create or replace function public.admin_anon_set_status(p_id uuid, p_status text) returns void
language plpgsql security definer set search_path = public
as $$
begin
  if not coalesce(public.is_admin(), false) then raise exception 'Admins only'; end if;
  if p_status not in ('live', 'hidden') then raise exception 'Bad status'; end if;
  update public.anon_posts set status = p_status where id = p_id;
end;
$$;

-- OWNER ONLY: who is behind each secret ID right now (gone 3 days after their last post). Download it before it clears.
create or replace function public.owner_anon_links()
returns table (secret_id text, username text, last_seen timestamptz, posts bigint)
language plpgsql security definer set search_path = public
as $$
begin
  if not coalesce(public.is_owner(), false) then raise exception 'Owner only'; end if;
  perform public.anon_purge();
  return query
    select s.secret_id, pr.username, s.last_seen, (select count(*) from public.anon_posts p where p.secret_id = s.secret_id)
    from public.anon_secrets s join public.profiles pr on pr.id = s.user_id
    order by s.last_seen desc;
end;
$$;

-- OWNER ONLY: the "Anonymous night is open" notification to everyone. Once per day.
create or replace function public.owner_anon_announce() returns integer
language plpgsql security definer set search_path = public
as $$
declare
  v_day text := to_char(now() at time zone 'Africa/Lagos', 'YYYY-MM-DD');
  v_count integer;
begin
  if not coalesce(public.is_owner(), false) then raise exception 'Owner only'; end if;
  if coalesce((select value from public.app_settings where key = 'anon_last_announce'), '') = v_day then raise exception 'Already sent today'; end if;
  insert into public.notifications (user_id, title, body, link)
    select id, 'It is anonymous night', 'Tell us an experience, a confession, or something you deeply want to share. Find it in Profile, Anonymous nights.', '/anonymous'
    from public.profiles where not suspended;
  get diagnostics v_count = row_count;
  insert into public.app_settings (key, value) values ('anon_last_announce', v_day)
    on conflict (key) do update set value = excluded.value;
  return v_count;
end;
$$;

revoke all on function public.anon_is_open(), public.anon_purge() from public, anon, authenticated;
revoke all on function public.anon_status(), public.anon_feed(integer, timestamptz), public.anon_record_views(uuid[]), public.post_anonymous(text), public.anon_report(uuid),
  public.admin_anon_list(integer), public.admin_anon_delete(uuid), public.admin_anon_set_status(uuid, text), public.owner_anon_links(), public.owner_anon_announce() from public, anon;
grant execute on function public.anon_status() to anon, authenticated;
grant execute on function public.anon_feed(integer, timestamptz), public.anon_record_views(uuid[]), public.post_anonymous(text), public.anon_report(uuid),
  public.admin_anon_list(integer), public.admin_anon_delete(uuid), public.admin_anon_set_status(uuid, text), public.owner_anon_links(), public.owner_anon_announce() to authenticated;
