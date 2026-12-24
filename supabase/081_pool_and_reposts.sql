-- 081: unclaimed points go to the Snacktic pool (not back to the givers), and reposts.
-- Run after 080. Safe to run twice.
--  * When a post is never claimed, its points are moved to the Snacktic pool. Only the owner can see the pool.
--  * Deleting a post before the claim window ends still gives the points back to the givers.
--  * A repost is a new post (with or without words) that carries the original underneath. A repost is also how you reply.

create table if not exists public.snacktic_pool (id uuid primary key default gen_random_uuid(), amount integer not null check (amount > 0), post_id uuid, note text, created_at timestamptz not null default now());
alter table public.snacktic_pool enable row level security;
drop policy if exists "no direct snacktic_pool" on public.snacktic_pool;
create policy "no direct snacktic_pool" on public.snacktic_pool for select using (false);

alter table public.feed_posts add column if not exists repost_of uuid references public.feed_posts(id) on delete set null;
create index if not exists feed_posts_repost_idx on public.feed_posts (repost_of) where repost_of is not null;

-- A repost may have no words of its own.
alter table public.feed_posts drop constraint if exists feed_posts_check;
alter table public.feed_posts drop constraint if exists feed_posts_has_content;
alter table public.feed_posts add constraint feed_posts_has_content check (char_length(btrim(body)) > 0 or coalesce(array_length(images, 1), 0) > 0 or repost_of is not null);

create or replace function public.owner_snacktic_pool() returns integer
language plpgsql security definer set search_path = public
as $$
begin
  if not coalesce(public.is_owner(), false) then raise exception 'Owner only'; end if;
  return coalesce((select sum(amount) from public.snacktic_pool), 0)::integer;
end;
$$;

create or replace function public.feed_settle() returns integer
language plpgsql security definer set search_path = public
as $$
declare r record; n integer := 0; after_days integer; win integer; tot integer;
begin
  if auth.uid() is null then return 0; end if;
  select claim_after_days, claim_window_days into after_days, win from public.feed_settings where id = 1;
  for r in select id from public.feed_posts
            where claimed_at is null and settled_at is null and deleted_at is null
              and created_at < now() - make_interval(days => coalesce(after_days, 7) + coalesce(win, 14))
            order by created_at limit 50 loop
    select coalesce(sum(amount), 0) into tot from public.feed_contributions where post_id = r.id and undone_at is null and refunded_at is null;
    if tot > 0 then insert into public.snacktic_pool (amount, post_id, note) values (tot, r.id, 'Unclaimed points'); end if;
    update public.feed_contributions set refunded_at = now() where post_id = r.id and undone_at is null and refunded_at is null;
    update public.feed_posts set settled_at = now() where id = r.id;
    n := n + 1;
  end loop;
  return n;
end;
$$;

drop function if exists public.feed_create_post(text, text[], boolean);
create or replace function public.feed_create_post(p_body text, p_images text[] default '{}', p_as_snacktic boolean default false, p_repost_of uuid default null) returns uuid
language plpgsql security definer set search_path = public
as $$
declare uid uuid := auth.uid(); new_id uuid; sus boolean; root uuid := p_repost_of;
begin
  if uid is null then raise exception 'Sign in first'; end if;
  select coalesce(suspended, false) into sus from public.profiles where id = uid;
  if sus then raise exception 'Your account is suspended'; end if;
  if coalesce(p_as_snacktic, false) and not public.feed_can_post_as_snacktic() then raise exception 'You cannot post as Snacktic'; end if;
  if not coalesce(p_as_snacktic, false) and (select count(*) from public.feed_posts where author_id = uid and not as_snacktic and created_at > now() - interval '1 day') >= 20 then
    raise exception 'That is plenty for today. Come back tomorrow.';
  end if;
  if exists (select 1 from unnest(coalesce(p_images, '{}')) i where split_part(i, '/', 1) <> uid::text) then raise exception 'Pictures must be your own'; end if;
  if root is not null then
    -- always point at the original, never at a repost of a repost
    select coalesce(repost_of, id) into root from public.feed_posts where id = p_repost_of and deleted_at is null;
    if root is null then raise exception 'That post is not available'; end if;
  end if;
  if root is null and char_length(btrim(coalesce(p_body, ''))) = 0 and coalesce(array_length(p_images, 1), 0) = 0 then raise exception 'Write something or add a picture first'; end if;
  insert into public.feed_posts (author_id, body, images, as_snacktic, repost_of) values (uid, btrim(coalesce(p_body, '')), coalesce(p_images, '{}'), coalesce(p_as_snacktic, false), root) returning id into new_id;
  return new_id;
end;
$$;

drop function if exists public.feed_list(integer, timestamptz, boolean);
create or replace function public.feed_list(p_limit integer default 20, p_before timestamptz default null, p_official boolean default false)
returns table (id uuid, author_id uuid, username text, avatar_url text, body text, images text[], created_at timestamptz, edited boolean, mine boolean,
               show_views boolean, shown_views integer, generated integer, my_given integer, can_undo boolean, claim_amount integer, claimed boolean, claim_open boolean, official boolean,
               repost_count integer, orig_id uuid, orig_username text, orig_avatar text, orig_body text, orig_images text[], orig_official boolean, orig_gone boolean)
language plpgsql security definer set search_path = public
as $$
declare uid uuid := auth.uid(); floor_views integer; after_days integer;
begin
  if uid is null then raise exception 'Sign in first'; end if;
  select views_from, claim_after_days into floor_views, after_days from public.feed_settings s where s.id = 1;
  return query
    select p.id, case when p.as_snacktic then null else p.author_id end,
           case when p.as_snacktic then 'Snacktic' else coalesce(nullif(pr.username, ''), 'Student') end,
           case when p.as_snacktic then null else pr.avatar_url end, p.body, p.images, p.created_at, p.edited_at is not null,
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
           case when p.author_id = uid and not p.as_snacktic then (select coalesce(sum(c.amount), 0)::integer from public.feed_contributions c where c.post_id = p.id and c.undone_at is null) else 0 end,
           p.claimed_at is not null,
           (p.author_id = uid and not p.as_snacktic and p.claimed_at is null and p.settled_at is null and p.created_at <= now() - make_interval(days => coalesce(after_days, 7))),
           p.as_snacktic,
           (select count(*)::integer from public.feed_posts r where r.repost_of = p.id and r.deleted_at is null),
           p.repost_of,
           case when o.id is null then null when o.as_snacktic then 'Snacktic' else coalesce(nullif(op.username, ''), 'Student') end,
           case when o.id is null or o.as_snacktic then null else op.avatar_url end,
           case when o.deleted_at is null then o.body else null end,
           case when o.deleted_at is null then o.images else null end,
           coalesce(o.as_snacktic, false),
           (p.repost_of is not null and (o.id is null or o.deleted_at is not null))
      from public.feed_posts p
      join public.profiles pr on pr.id = p.author_id
      left join public.feed_posts o on o.id = p.repost_of
      left join public.profiles op on op.id = o.author_id
     where p.deleted_at is null and p.expires_at > now() and (p_before is null or p.created_at < p_before) and (not coalesce(p_official, false) or p.as_snacktic)
     order by p.created_at desc
     limit greatest(1, least(coalesce(p_limit, 20), 50));
end;
$$;

revoke all on function public.owner_snacktic_pool(), public.feed_create_post(text, text[], boolean, uuid), public.feed_list(integer, timestamptz, boolean) from public, anon;
grant execute on function public.owner_snacktic_pool(), public.feed_create_post(text, text[], boolean, uuid), public.feed_list(integer, timestamptz, boolean) to authenticated;
notify pgrst, 'reload schema';
