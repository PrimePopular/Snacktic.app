-- 110: scheduled posts, admin points that arrive slowly, friendlier ranking for older posts. Run after 109. Safe to run twice.

-- ── Scheduled posts ─────────────────────────────────────────────────────────
create table if not exists public.scheduler_access (user_id uuid primary key references public.profiles (id) on delete cascade, added_at timestamptz not null default now());
alter table public.scheduler_access enable row level security;
revoke all on public.scheduler_access from anon, authenticated;

create table if not exists public.scheduled_posts (
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null references public.profiles (id) on delete cascade,
  as_snacktic boolean not null default false,
  body text not null default '',
  images text[] not null default '{}',
  publish_at timestamptz not null,
  created_at timestamptz not null default now(),
  published_at timestamptz,
  post_id uuid,
  cancelled_at timestamptz
);
create index if not exists scheduled_posts_due on public.scheduled_posts (publish_at) where published_at is null and cancelled_at is null;
alter table public.scheduled_posts enable row level security;
revoke all on public.scheduled_posts from anon, authenticated;

create or replace function public.can_schedule() returns boolean
language sql stable security definer set search_path = public
as $$ select auth.uid() is not null and (coalesce(public.is_owner(), false) or exists (select 1 from public.scheduler_access where user_id = auth.uid())) $$;

create or replace function public.schedule_post(p_body text, p_images text[], p_as_snacktic boolean, p_at timestamptz) returns uuid
language plpgsql security definer set search_path = public
as $$
declare uid uuid := auth.uid(); new_id uuid;
begin
  if not public.can_schedule() then raise exception 'You cannot schedule posts'; end if;
  if coalesce((select suspended from public.profiles where id = uid), false) then raise exception 'Your account is suspended'; end if;
  if coalesce(p_as_snacktic, false) and not public.feed_can_post_as_snacktic() then raise exception 'You cannot post as Snacktic'; end if;
  if p_at is null or p_at < now() + interval '1 minute' then raise exception 'Pick a time in the future'; end if;
  if p_at > now() + interval '120 days' then raise exception 'That is too far ahead (120 days at most)'; end if;
  if (select count(*) from public.scheduled_posts where author_id = uid and published_at is null and cancelled_at is null) >= 200 then raise exception 'You have 200 posts waiting. Let some go out first.'; end if;
  if exists (select 1 from unnest(coalesce(p_images, '{}')) i where split_part(i, '/', 1) <> uid::text) then raise exception 'Pictures must be your own'; end if;
  if char_length(btrim(coalesce(p_body, ''))) = 0 and coalesce(array_length(p_images, 1), 0) = 0 then raise exception 'Write something or add a picture first'; end if;
  insert into public.scheduled_posts (author_id, as_snacktic, body, images, publish_at) values (uid, coalesce(p_as_snacktic, false), btrim(coalesce(p_body, '')), coalesce(p_images, '{}'), p_at) returning id into new_id;
  return new_id;
end $$;

-- The waiting posts: your own. The owner sees everyone's.
create or replace function public.my_scheduled() returns jsonb
language plpgsql stable security definer set search_path = public
as $$
begin
  if not public.can_schedule() then return '[]'::jsonb; end if;
  return (select coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'body', s.body, 'images', s.images, 'at', s.publish_at, 'asSnacktic', s.as_snacktic, 'by', p.username, 'mine', s.author_id = auth.uid()) order by s.publish_at), '[]'::jsonb)
          from public.scheduled_posts s join public.profiles p on p.id = s.author_id
          where s.published_at is null and s.cancelled_at is null and (s.author_id = auth.uid() or coalesce(public.is_owner(), false)));
end $$;

create or replace function public.cancel_scheduled(p_id uuid) returns void
language plpgsql security definer set search_path = public
as $$
begin
  if not public.can_schedule() then raise exception 'You cannot schedule posts'; end if;
  update public.scheduled_posts set cancelled_at = now()
   where id = p_id and published_at is null and cancelled_at is null and (author_id = auth.uid() or coalesce(public.is_owner(), false));
end $$;

-- Posts whose time has come go out. Runs whenever a signed-in student opens the Feed.
create or replace function public.feed_publish_due() returns integer
language plpgsql security definer set search_path = public
as $$
declare r record; new_id uuid; n integer := 0;
begin
  for r in select * from public.scheduled_posts where published_at is null and cancelled_at is null and publish_at <= now() order by publish_at limit 50 for update skip locked loop
    if coalesce((select suspended from public.profiles where id = r.author_id), false) then
      update public.scheduled_posts set cancelled_at = now() where id = r.id;
    else
      insert into public.feed_posts (author_id, body, images, as_snacktic) values (r.author_id, r.body, r.images, r.as_snacktic) returning id into new_id;
      update public.scheduled_posts set published_at = now(), post_id = new_id where id = r.id;
      n := n + 1;
    end if;
  end loop;
  return n;
end $$;

create or replace function public.owner_set_scheduler(p_username text, p_on boolean) returns text
language plpgsql security definer set search_path = public
as $$
declare uid uuid; nm text;
begin
  if not coalesce(public.is_owner(), false) then raise exception 'Owner only'; end if;
  select id, username into uid, nm from public.profiles where lower(username) = lower(btrim(coalesce(p_username, '')));
  if uid is null then raise exception 'No student with that username'; end if;
  if coalesce(p_on, false) then insert into public.scheduler_access (user_id) values (uid) on conflict do nothing;
  else delete from public.scheduler_access where user_id = uid; end if;
  return nm;
end $$;

create or replace function public.owner_schedulers() returns jsonb
language plpgsql stable security definer set search_path = public
as $$
begin
  if not coalesce(public.is_owner(), false) then raise exception 'Owner only'; end if;
  return (select coalesce(jsonb_agg(jsonb_build_object('username', p.username) order by p.username), '[]'::jsonb) from public.scheduler_access a join public.profiles p on p.id = a.user_id);
end $$;

-- ── Admin points arrive slowly ──────────────────────────────────────────────
-- When the team gives more than the normal most, the normal most lands now and the rest follows over about 3 days.
create table if not exists public.feed_drips (
  post_id uuid not null references public.feed_posts (id) on delete cascade,
  giver_id uuid not null references public.profiles (id) on delete cascade,
  remaining integer not null check (remaining > 0),
  per_step integer not null check (per_step > 0),
  step_minutes integer not null default 30,
  next_at timestamptz not null,
  primary key (post_id, giver_id)
);
alter table public.feed_drips enable row level security;
revoke all on public.feed_drips from anon, authenticated;

create or replace function public.feed_contribute(p_post uuid, p_amount integer default null) returns integer
language plpgsql security definer set search_path = public
as $$
declare uid uuid := auth.uid(); amt integer; cap integer; bal integer; author uuid; total integer; now_amt integer; held integer;
begin
  if uid is null then raise exception 'Sign in first'; end if;
  if coalesce((select suspended from public.profiles where id = uid), false) then raise exception 'Your account is suspended'; end if;
  perform pg_advisory_xact_lock(hashtext(uid::text));
  select author_id into author from public.feed_posts where id = p_post and deleted_at is null and expires_at > now() and settled_at is null;
  if author is null then raise exception 'That post is not available'; end if;
  if exists (select 1 from public.feed_contributions where post_id = p_post and giver_id = uid and undone_at is null) then raise exception 'You already gave to this post'; end if;
  amt := coalesce(p_amount, public.feed_my_tap());
  select max_tap into cap from public.feed_settings where id = 1;
  cap := coalesce(cap, 10);
  if amt < 1 then raise exception 'Give at least 1 point'; end if;
  if not public.feed_is_team() and amt > cap then raise exception 'The most you can give is % points at a time', cap; end if;
  select coalesce(sum(amount), 0) into bal from public.points_transactions where user_id = uid;
  if bal < amt then raise exception 'You need % points for this. You have %.', amt, bal; end if;
  now_amt := least(amt, cap);
  held := amt - now_amt;
  insert into public.feed_contributions (post_id, giver_id, amount) values (p_post, uid, now_amt);
  insert into public.points_transactions (user_id, amount, kind, note) values (uid, -amt, 'spread_give', 'Appreciated a post');
  if held > 0 then
    insert into public.feed_drips (post_id, giver_id, remaining, per_step, next_at)
      values (p_post, uid, held, greatest(1, ceil(held / 144.0)::integer), now() + interval '30 minutes')
      on conflict (post_id, giver_id) do update set remaining = excluded.remaining, per_step = excluded.per_step, next_at = excluded.next_at;
  end if;
  select coalesce(sum(amount), 0) into total from public.feed_contributions where post_id = p_post and undone_at is null;
  return total;
end $$;

create or replace function public.feed_uncontribute(p_post uuid) returns integer
language plpgsql security definer set search_path = public
as $$
declare uid uuid := auth.uid(); c record; total integer; rem integer;
begin
  if uid is null then raise exception 'Sign in first'; end if;
  perform pg_advisory_xact_lock(hashtext(uid::text));
  select * into c from public.feed_contributions
   where post_id = p_post and giver_id = uid and undone_at is null and refunded_at is null and created_at > now() - interval '3 minutes'
   order by created_at desc limit 1;
  if c.id is null then raise exception 'It is too late to take that back'; end if;
  update public.feed_contributions set undone_at = now() where id = c.id;
  insert into public.points_transactions (user_id, amount, kind, note) values (uid, c.amount, 'spread_refund', 'Took back a contribution');
  delete from public.feed_drips where post_id = p_post and giver_id = uid returning remaining into rem;
  if coalesce(rem, 0) > 0 then insert into public.points_transactions (user_id, amount, kind, note) values (uid, rem, 'spread_refund', 'Took back a contribution'); end if;
  select coalesce(sum(amount), 0) into total from public.feed_contributions where post_id = p_post and undone_at is null;
  return total;
end $$;

create or replace function public.feed_drip_run() returns integer
language plpgsql security definer set search_path = public
as $$
declare r record; cid uuid; steps integer; add_amt integer; n integer := 0;
begin
  for r in select * from public.feed_drips where next_at <= now() order by next_at limit 200 for update skip locked loop
    select id into cid from public.feed_contributions where post_id = r.post_id and giver_id = r.giver_id and undone_at is null and refunded_at is null order by created_at desc limit 1;
    if cid is null or not exists (select 1 from public.feed_posts where id = r.post_id and deleted_at is null and settled_at is null and expires_at > now()) then
      insert into public.points_transactions (user_id, amount, kind, note) values (r.giver_id, r.remaining, 'spread_refund', 'A post ended before all your points arrived');
      delete from public.feed_drips where post_id = r.post_id and giver_id = r.giver_id;
    else
      steps := 1 + floor(extract(epoch from (now() - r.next_at)) / (r.step_minutes * 60.0))::integer;
      add_amt := least(r.remaining, r.per_step * steps);
      update public.feed_contributions set amount = amount + add_amt where id = cid;
      if r.remaining - add_amt <= 0 then delete from public.feed_drips where post_id = r.post_id and giver_id = r.giver_id;
      else update public.feed_drips set remaining = remaining - add_amt, next_at = r.next_at + make_interval(mins => r.step_minutes * steps) where post_id = r.post_id and giver_id = r.giver_id; end if;
      n := n + 1;
    end if;
  end loop;
  return n;
end $$;

create or replace function public.feed_settle() returns integer
language plpgsql security definer set search_path = public
as $$
declare r record; n integer := 0; after_days integer; win integer; tot integer;
begin
  if auth.uid() is null then return 0; end if;
  perform public.feed_publish_due();
  perform public.feed_drip_run();
  select claim_after_days, claim_window_days into after_days, win from public.feed_settings where id = 1;
  for r in select id from public.feed_posts
            where claimed_at is null and settled_at is null and deleted_at is null
              and greatest(created_at, coalesce(live_from, created_at)) < now() - make_interval(days => coalesce(after_days, 7) + coalesce(win, 14))
            order by created_at limit 50 loop
    select coalesce(sum(amount), 0) into tot from public.feed_contributions where post_id = r.id and undone_at is null and refunded_at is null;
    if tot > 0 then insert into public.snacktic_pool (amount, post_id, note) values (tot, r.id, 'Unclaimed points'); end if;
    update public.feed_contributions set refunded_at = now() where post_id = r.id and undone_at is null and refunded_at is null;
    update public.feed_posts set settled_at = now() where id = r.id;
    n := n + 1;
  end loop;
  return n;
end $$;

-- ── Older posts count a bit more ────────────────────────────────────────────
-- Only changes the dials that are still on their starting value, so anything you set by hand stays.
update public.feed_weights set value = 0.5 where key = 'fresh' and value = 1.0;
update public.feed_weights set value = 1.0 where key = 'luck' and value = 0.7;

revoke all on function public.can_schedule(), public.schedule_post(text, text[], boolean, timestamptz), public.my_scheduled(), public.cancel_scheduled(uuid),
  public.feed_publish_due(), public.owner_set_scheduler(text, boolean), public.owner_schedulers(), public.feed_drip_run() from public, anon;
grant execute on function public.can_schedule(), public.schedule_post(text, text[], boolean, timestamptz), public.my_scheduled(), public.cancel_scheduled(uuid),
  public.owner_set_scheduler(text, boolean), public.owner_schedulers() to authenticated;
revoke all on function public.feed_contribute(uuid, integer), public.feed_uncontribute(uuid), public.feed_settle() from public, anon;
grant execute on function public.feed_contribute(uuid, integer), public.feed_uncontribute(uuid), public.feed_settle() to authenticated;
notify pgrst, 'reload schema';
