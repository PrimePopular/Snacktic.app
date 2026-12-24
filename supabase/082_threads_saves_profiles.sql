-- 082: respond (threads), repost (a plain repost that shows on your profile), save (private), and public profile pages for posts.
-- Run after 081. Safe to run twice.
--  * Respond = a new post that answers another post. It keeps a link to the post it answers, so a thread can be shown in order.
--  * Repost = one tap, no writing. It shows in the Reposts list of the person's profile. It never fills the main timeline.
--  * Save = private. Nobody but you can see what you saved.
--  * A Snacktic post can be given points by anyone, including the admin who wrote it.

alter table public.feed_posts add column if not exists reply_to uuid references public.feed_posts(id) on delete set null;
create index if not exists feed_posts_reply_idx on public.feed_posts (reply_to) where reply_to is not null;
-- Posts that update 133 made as "reposts with words" are really responses.
update public.feed_posts set reply_to = repost_of where repost_of is not null and reply_to is null;

create table if not exists public.feed_reposts (
  user_id uuid not null references public.profiles(id) on delete cascade,
  post_id uuid not null references public.feed_posts(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, post_id)
);
create table if not exists public.feed_saves (
  user_id uuid not null references public.profiles(id) on delete cascade,
  post_id uuid not null references public.feed_posts(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, post_id)
);
alter table public.feed_reposts enable row level security;
alter table public.feed_saves enable row level security;
drop policy if exists "no direct feed_reposts" on public.feed_reposts;
create policy "no direct feed_reposts" on public.feed_reposts for select using (false);
drop policy if exists "no direct feed_saves" on public.feed_saves;
create policy "no direct feed_saves" on public.feed_saves for select using (false);

-- Everything a post card needs, for a list of post ids. The caller orders by ord.
drop function if exists public.feed_rows(uuid[]);
create or replace function public.feed_rows(p_ids uuid[])
returns table (id uuid, author_id uuid, username text, avatar_url text, body text, images text[], created_at timestamptz, edited boolean, mine boolean,
               show_views boolean, shown_views integer, generated integer, my_given integer, can_undo boolean, claim_amount integer, claimed boolean, claim_open boolean, official boolean,
               repost_count integer, reply_count integer, my_reposted boolean, my_saved boolean,
               orig_id uuid, orig_username text, orig_avatar text, orig_body text, orig_images text[], orig_official boolean, orig_gone boolean, ord integer)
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
           (select count(*)::integer from public.feed_reposts r where r.post_id = p.id),
           (select count(*)::integer from public.feed_posts c where c.reply_to = p.id and c.deleted_at is null),
           exists (select 1 from public.feed_reposts r where r.post_id = p.id and r.user_id = uid),
           exists (select 1 from public.feed_saves v where v.post_id = p.id and v.user_id = uid),
           p.reply_to,
           case when o.id is null then null when o.as_snacktic then 'Snacktic' else coalesce(nullif(op.username, ''), 'Student') end,
           case when o.id is null or o.as_snacktic then null else op.avatar_url end,
           case when o.deleted_at is null then o.body else null end,
           case when o.deleted_at is null then o.images else null end,
           coalesce(o.as_snacktic, false),
           (p.reply_to is not null and (o.id is null or o.deleted_at is not null)),
           array_position(p_ids, p.id)
      from public.feed_posts p
      join public.profiles pr on pr.id = p.author_id
      left join public.feed_posts o on o.id = p.reply_to
      left join public.profiles op on op.id = o.author_id
     where p.id = any (p_ids) and p.deleted_at is null and p.expires_at > now();
end;
$$;

-- The timeline: newest first, or only Snacktic's posts.
drop function if exists public.feed_list(integer, timestamptz, boolean);
create or replace function public.feed_list(p_limit integer default 20, p_before timestamptz default null, p_official boolean default false)
returns table (id uuid, author_id uuid, username text, avatar_url text, body text, images text[], created_at timestamptz, edited boolean, mine boolean,
               show_views boolean, shown_views integer, generated integer, my_given integer, can_undo boolean, claim_amount integer, claimed boolean, claim_open boolean, official boolean,
               repost_count integer, reply_count integer, my_reposted boolean, my_saved boolean,
               orig_id uuid, orig_username text, orig_avatar text, orig_body text, orig_images text[], orig_official boolean, orig_gone boolean, ord integer)
language plpgsql security definer set search_path = public
as $$
declare ids uuid[];
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  select coalesce(array_agg(x.id order by x.created_at desc), '{}') into ids from (
    select p.id, p.created_at from public.feed_posts p
     where p.deleted_at is null and p.expires_at > now() and (p_before is null or p.created_at < p_before) and (not coalesce(p_official, false) or p.as_snacktic)
     order by p.created_at desc limit greatest(1, least(coalesce(p_limit, 20), 50))) x;
  return query select * from public.feed_rows(ids) order by ord;
end;
$$;

-- A thread: the posts above (oldest first), the post itself, then its direct responses.
create or replace function public.feed_thread(p_post uuid)
returns table (id uuid, author_id uuid, username text, avatar_url text, body text, images text[], created_at timestamptz, edited boolean, mine boolean,
               show_views boolean, shown_views integer, generated integer, my_given integer, can_undo boolean, claim_amount integer, claimed boolean, claim_open boolean, official boolean,
               repost_count integer, reply_count integer, my_reposted boolean, my_saved boolean,
               orig_id uuid, orig_username text, orig_avatar text, orig_body text, orig_images text[], orig_official boolean, orig_gone boolean, ord integer)
language plpgsql security definer set search_path = public
as $$
declare up uuid[]; below uuid[];
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  with recursive chain(id, parent, depth) as (
    select p.id, p.reply_to, 0 from public.feed_posts p where p.id = p_post
    union all
    select q.id, q.reply_to, c.depth + 1 from public.feed_posts q join chain c on q.id = c.parent where c.depth < 12 and q.deleted_at is null
  )
  select coalesce(array_agg(chain.id order by chain.depth desc), '{}') into up from chain where chain.depth > 0;
  select coalesce(array_agg(r.id order by r.created_at), '{}') into below from (
    select c.id, c.created_at from public.feed_posts c where c.reply_to = p_post and c.deleted_at is null order by c.created_at limit 60) r;
  -- the rows come back with their own ord, so number them by position in the combined list
  return query select f.id, f.author_id, f.username, f.avatar_url, f.body, f.images, f.created_at, f.edited, f.mine, f.show_views, f.shown_views, f.generated, f.my_given, f.can_undo,
                      f.claim_amount, f.claimed, f.claim_open, f.official, f.repost_count, f.reply_count, f.my_reposted, f.my_saved,
                      f.orig_id, f.orig_username, f.orig_avatar, f.orig_body, f.orig_images, f.orig_official, f.orig_gone, f.ord
                 from public.feed_rows(up || array[p_post] || below) f order by f.ord;
end;
$$;

-- One person's page: their posts, their reposts, or (only for yourself) your saves.
create or replace function public.feed_user_posts(p_user uuid, p_kind text default 'posts', p_before timestamptz default null, p_limit integer default 20)
returns table (id uuid, author_id uuid, username text, avatar_url text, body text, images text[], created_at timestamptz, edited boolean, mine boolean,
               show_views boolean, shown_views integer, generated integer, my_given integer, can_undo boolean, claim_amount integer, claimed boolean, claim_open boolean, official boolean,
               repost_count integer, reply_count integer, my_reposted boolean, my_saved boolean,
               orig_id uuid, orig_username text, orig_avatar text, orig_body text, orig_images text[], orig_official boolean, orig_gone boolean, ord integer)
language plpgsql security definer set search_path = public
as $$
declare ids uuid[]; lim integer := greatest(1, least(coalesce(p_limit, 20), 50));
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  if p_kind = 'reposts' then
    select coalesce(array_agg(x.post_id order by x.at desc), '{}') into ids from (
      select r.post_id, r.created_at as at from public.feed_reposts r join public.feed_posts p on p.id = r.post_id
       where r.user_id = p_user and p.deleted_at is null and (p_before is null or r.created_at < p_before) order by r.created_at desc limit lim) x;
  elsif p_kind = 'saved' then
    if p_user is distinct from auth.uid() then return; end if;
    select coalesce(array_agg(x.post_id order by x.at desc), '{}') into ids from (
      select v.post_id, v.created_at as at from public.feed_saves v join public.feed_posts p on p.id = v.post_id
       where v.user_id = p_user and p.deleted_at is null and (p_before is null or v.created_at < p_before) order by v.created_at desc limit lim) x;
  else
    select coalesce(array_agg(x.id order by x.created_at desc), '{}') into ids from (
      select p.id, p.created_at from public.feed_posts p
       where p.author_id = p_user and not p.as_snacktic and p.deleted_at is null and p.expires_at > now() and (p_before is null or p.created_at < p_before)
       order by p.created_at desc limit lim) x;
  end if;
  return query select * from public.feed_rows(ids) order by ord;
end;
$$;

-- Public face of a person: nickname, bio, banner, picture. Never an email.
create or replace function public.feed_profile(p_user uuid)
returns table (user_id uuid, username text, bio text, banner text, avatar_url text, posts integer, reposts integer)
language sql stable security definer set search_path = public
as $$
  select p.id, coalesce(nullif(p.username, ''), 'Student'), coalesce(p.bio, ''), p.banner, p.avatar_url,
         (select count(*)::integer from public.feed_posts f where f.author_id = p.id and not f.as_snacktic and f.deleted_at is null),
         (select count(*)::integer from public.feed_reposts r where r.user_id = p.id)
    from public.profiles p where p.id = p_user and auth.uid() is not null
$$;

create or replace function public.feed_toggle_repost(p_post uuid) returns boolean
language plpgsql security definer set search_path = public
as $$
declare uid uuid := auth.uid();
begin
  if uid is null then raise exception 'Sign in first'; end if;
  if not exists (select 1 from public.feed_posts where id = p_post and deleted_at is null) then raise exception 'That post is not available'; end if;
  if exists (select 1 from public.feed_reposts where user_id = uid and post_id = p_post) then
    delete from public.feed_reposts where user_id = uid and post_id = p_post;
    return false;
  end if;
  insert into public.feed_reposts (user_id, post_id) values (uid, p_post);
  return true;
end;
$$;
create or replace function public.feed_toggle_save(p_post uuid) returns boolean
language plpgsql security definer set search_path = public
as $$
declare uid uuid := auth.uid();
begin
  if uid is null then raise exception 'Sign in first'; end if;
  if not exists (select 1 from public.feed_posts where id = p_post and deleted_at is null) then raise exception 'That post is not available'; end if;
  if exists (select 1 from public.feed_saves where user_id = uid and post_id = p_post) then
    delete from public.feed_saves where user_id = uid and post_id = p_post;
    return false;
  end if;
  insert into public.feed_saves (user_id, post_id) values (uid, p_post);
  return true;
end;
$$;

-- Posting: p_reply_to makes it a response. The old repost_of argument is gone.
drop function if exists public.feed_create_post(text, text[], boolean, uuid);
create or replace function public.feed_create_post(p_body text, p_images text[] default '{}', p_as_snacktic boolean default false, p_reply_to uuid default null) returns uuid
language plpgsql security definer set search_path = public
as $$
declare uid uuid := auth.uid(); new_id uuid; sus boolean;
begin
  if uid is null then raise exception 'Sign in first'; end if;
  select coalesce(suspended, false) into sus from public.profiles where id = uid;
  if sus then raise exception 'Your account is suspended'; end if;
  if coalesce(p_as_snacktic, false) and not public.feed_can_post_as_snacktic() then raise exception 'You cannot post as Snacktic'; end if;
  if not coalesce(p_as_snacktic, false) and (select count(*) from public.feed_posts where author_id = uid and not as_snacktic and created_at > now() - interval '1 day') >= 20 then
    raise exception 'That is plenty for today. Come back tomorrow.';
  end if;
  if exists (select 1 from unnest(coalesce(p_images, '{}')) i where split_part(i, '/', 1) <> uid::text) then raise exception 'Pictures must be your own'; end if;
  if char_length(btrim(coalesce(p_body, ''))) = 0 and coalesce(array_length(p_images, 1), 0) = 0 then raise exception 'Write something or add a picture first'; end if;
  if p_reply_to is not null and not exists (select 1 from public.feed_posts where id = p_reply_to and deleted_at is null) then raise exception 'That post is not available'; end if;
  insert into public.feed_posts (author_id, body, images, as_snacktic, reply_to) values (uid, btrim(coalesce(p_body, '')), coalesce(p_images, '{}'), coalesce(p_as_snacktic, false), p_reply_to) returning id into new_id;
  return new_id;
end;
$$;

-- Points: you may not give to your own post, except a Snacktic post (it belongs to the account, not to you).
create or replace function public.feed_contribute(p_post uuid, p_amount integer default null) returns integer
language plpgsql security definer set search_path = public
as $$
declare uid uuid := auth.uid(); amt integer; cap integer; bal integer; author uuid; official boolean; total integer;
begin
  if uid is null then raise exception 'Sign in first'; end if;
  if coalesce((select suspended from public.profiles where id = uid), false) then raise exception 'Your account is suspended'; end if;
  perform pg_advisory_xact_lock(hashtext(uid::text));
  select author_id, as_snacktic into author, official from public.feed_posts where id = p_post and deleted_at is null and expires_at > now() and settled_at is null;
  if author is null then raise exception 'That post is not available'; end if;
  if author = uid and not official then raise exception 'You cannot give points to your own post'; end if;
  if exists (select 1 from public.feed_contributions where post_id = p_post and giver_id = uid and undone_at is null) then raise exception 'You already gave to this post'; end if;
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

revoke all on function public.feed_rows(uuid[]), public.feed_list(integer, timestamptz, boolean), public.feed_thread(uuid), public.feed_user_posts(uuid, text, timestamptz, integer),
  public.feed_profile(uuid), public.feed_toggle_repost(uuid), public.feed_toggle_save(uuid), public.feed_create_post(text, text[], boolean, uuid) from public, anon;
grant execute on function public.feed_list(integer, timestamptz, boolean), public.feed_thread(uuid), public.feed_user_posts(uuid, text, timestamptz, integer),
  public.feed_profile(uuid), public.feed_toggle_repost(uuid), public.feed_toggle_save(uuid), public.feed_create_post(text, text[], boolean, uuid) to authenticated;
-- feed_rows is internal: only the functions above (which run as their owner) call it.
notify pgrst, 'reload schema';
