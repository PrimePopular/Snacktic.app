-- 111: team delete sends points to Snacktic, "Boosting now" list, the Planner badge, place popularity. Run after 110. Safe to run twice.

-- ── Team delete: the points people gave to the post go to the Snacktic account ──
create or replace function public.team_delete_post(p_id uuid) returns integer
language plpgsql security definer set search_path = public
as $$
declare tot integer := 0; done boolean := false;
begin
  if not public.feed_is_team() then raise exception 'Team only'; end if;
  update public.feed_posts set deleted_at = now() where id = p_id and deleted_at is null returning true into done;
  if not coalesce(done, false) then return 0; end if;
  if not exists (select 1 from public.feed_posts where id = p_id and claimed_at is not null) then
    select coalesce(sum(amount), 0) into tot from public.feed_contributions where post_id = p_id and undone_at is null and refunded_at is null;
    if tot > 0 then insert into public.snacktic_pool (amount, post_id, note) values (tot, p_id, 'A post was deleted by the team'); end if;
    update public.feed_contributions set refunded_at = now() where post_id = p_id and undone_at is null and refunded_at is null;
  end if;
  return tot;
end $$;

-- ── Boosting now (team only): points still arriving, how many have arrived, when the last lands ──
create or replace function public.owner_boosting() returns jsonb
language plpgsql stable security definer set search_path = public
as $$
begin
  if not public.feed_is_team() then raise exception 'Team only'; end if;
  return (select coalesce(jsonb_agg(x order by x->>'lastAt'), '[]'::jsonb) from (
    select jsonb_build_object(
      'postId', d.post_id, 'by', g.username, 'body', left(coalesce(p.body, ''), 80),
      'arrived', coalesce((select sum(c.amount) from public.feed_contributions c where c.post_id = d.post_id and c.undone_at is null), 0),
      'remaining', d.remaining,
      'goal', coalesce((select sum(c.amount) from public.feed_contributions c where c.post_id = d.post_id and c.undone_at is null), 0) + d.remaining,
      'lastAt', d.next_at + make_interval(mins => d.step_minutes * greatest(0, ceil(d.remaining::numeric / d.per_step)::integer - 1))
    ) as x
    from public.feed_drips d join public.feed_posts p on p.id = d.post_id join public.profiles g on g.id = d.giver_id
    where p.deleted_at is null) t);
end $$;

-- ── The Planner badge: earned by liking enough posts; the owner sets how many ──
create table if not exists public.badge_rules (slug text primary key, threshold integer not null check (threshold between 1 and 100000));
alter table public.badge_rules enable row level security;
revoke all on public.badge_rules from anon, authenticated;
insert into public.badge_rules (slug, threshold) values ('planner', 3) on conflict do nothing;

alter table public.earned_badges drop constraint if exists earned_badges_slug_check;
alter table public.earned_badges add constraint earned_badges_slug_check check (slug in
  ('night-crawler', 'amebo', 'event-creator', 'detective', 'streak-100', 'squad', 'squad-100', 'squad-1000', 'gamer', 'planner'));

create or replace function public.owner_badge_rules() returns jsonb
language plpgsql stable security definer set search_path = public
as $$
begin
  if not coalesce(public.is_owner(), false) then raise exception 'Owner only'; end if;
  return (select coalesce(jsonb_object_agg(slug, threshold), '{}'::jsonb) from public.badge_rules);
end $$;
create or replace function public.owner_set_badge_rule(p_slug text, p_threshold integer) returns void
language plpgsql security definer set search_path = public
as $$
begin
  if not coalesce(public.is_owner(), false) then raise exception 'Owner only'; end if;
  if p_slug <> 'planner' then raise exception 'Unknown rule'; end if;
  insert into public.badge_rules (slug, threshold) values (p_slug, greatest(1, least(coalesce(p_threshold, 3), 100000)))
    on conflict (slug) do update set threshold = excluded.threshold;
end $$;

create or replace function public.can_schedule() returns boolean
language sql stable security definer set search_path = public
as $$ select auth.uid() is not null and (coalesce(public.is_owner(), false)
  or exists (select 1 from public.scheduler_access where user_id = auth.uid())
  or exists (select 1 from public.earned_badges where user_id = auth.uid() and slug = 'planner')) $$;

create or replace function public.earn_checks() returns text[]
language plpgsql security definer set search_path = public
as $$
declare
  uid uuid := auth.uid(); got text[] := '{}'; inv integer; plays integer; likes integer; thr integer; run integer := 0; d date := (now() at time zone 'Africa/Lagos')::date; ok boolean;
begin
  if uid is null then return got; end if;
  if exists (select 1 from public.profiles where id = uid and role in ('owner')) then return got; end if;

  select count(*) into inv from public.invites where referrer_id = uid;
  if inv >= 4 and public.earn_badge(uid, 'squad') then got := array_append(got, 'squad'::text); end if;
  if inv >= 100 and public.earn_badge(uid, 'squad-100') then got := array_append(got, 'squad-100'::text); end if;
  if inv >= 1000 and public.earn_badge(uid, 'squad-1000') then got := array_append(got, 'squad-1000'::text); end if;

  select count(*) into plays from public.game_plays where user_id = uid;
  if plays >= 30 and public.earn_badge(uid, 'gamer') then got := array_append(got, 'gamer'::text); end if;

  select count(distinct post_id) into likes from public.feed_contributions where giver_id = uid and undone_at is null;
  select coalesce((select threshold from public.badge_rules where slug = 'planner'), 3) into thr;
  if likes >= thr and public.earn_badge(uid, 'planner') then got := array_append(got, 'planner'::text); end if;

  if not exists (select 1 from public.earned_badges where user_id = uid and slug = 'streak-100') then
    ok := exists (select 1 from public.daily_usage where user_id = uid and day = d and seconds >= 300);
    if not ok then d := d - 1; end if;
    loop
      exit when not exists (select 1 from public.daily_usage where user_id = uid and day = d and seconds >= 300);
      run := run + 1; d := d - 1; exit when run >= 100;
    end loop;
    if run >= 100 and public.earn_badge(uid, 'streak-100') then got := array_append(got, 'streak-100'::text); end if;
  end if;
  return got;
end $$;

-- ── Place popularity: who opened, called or asked directions, so the most-used places come first ──
create table if not exists public.place_hits (
  place_id uuid not null, user_id uuid not null references public.profiles (id) on delete cascade,
  hits integer not null default 1, last_at timestamptz not null default now(),
  primary key (place_id, user_id)
);
alter table public.place_hits enable row level security;
revoke all on public.place_hits from anon, authenticated;

create or replace function public.place_hit(p_place uuid) returns void
language plpgsql security definer set search_path = public
as $$
begin
  if auth.uid() is null or p_place is null then return; end if;
  insert into public.place_hits (place_id, user_id) values (p_place, auth.uid())
    on conflict (place_id, user_id) do update set hits = least(public.place_hits.hits + 1, 50), last_at = now();
end $$;

-- Everyone may read the ranking (it is only a number per place, no names).
create or replace function public.place_ranks() returns table (place_id uuid, score integer)
language sql stable security definer set search_path = public
as $$
  select h.place_id, (count(*) * 3 + sum(least(h.hits, 5)))::integer from public.place_hits h where h.last_at > now() - interval '60 days' group by h.place_id
$$;

revoke all on function public.team_delete_post(uuid), public.owner_boosting(), public.owner_badge_rules(), public.owner_set_badge_rule(text, integer),
  public.place_hit(uuid), public.place_ranks(), public.earn_checks(), public.can_schedule() from public, anon;
grant execute on function public.team_delete_post(uuid), public.owner_boosting(), public.owner_badge_rules(), public.owner_set_badge_rule(text, integer),
  public.place_hit(uuid), public.earn_checks(), public.can_schedule() to authenticated;
grant execute on function public.place_ranks() to anon, authenticated;
notify pgrst, 'reload schema';
