-- 105: the Feed brain. Run after 104. Safe to run twice.
--  * The Feed now learns from what people DO, not only from likes: reading a post for a few seconds, opening it, scrolling past it
--    quickly, or tapping "Not interested". Hidden posts never come back. Three quick skips of a topic you do not otherwise
--    engage with quietly lowers that topic for a week (one skip never counts).
--  * New students (no history yet) get what is trending in each topic, plus posts from the people who invited them and the
--    people they are connected to. As they use the Feed, their own taste takes over.
--  * The mix of older posts (feed_resurface) now has four sources: trending in a topic, people you know, what students with a
--    similar taste liked, and one topic you rarely see (exploration).
--  * The order inside each page is re-checked so the page is not six posts by one person or six posts on one topic.
--  * Posts that many people hide lose rank (integrity). New posts with few views get a small lift so they are tested.
--  * Every weight is a number the owner can change in Admin > Feed brain. Topic words can be added there too.
-- Nobody sees any of this. Signals are private and are deleted after 30 days.

-- ── Weights the owner can change ─────────────────────────────────────────────
create table if not exists public.feed_weights (key text primary key, value numeric not null, note text not null default '');
alter table public.feed_weights enable row level security;
revoke all on public.feed_weights from anon, authenticated;

create or replace function public.feed_default_weights() returns table (key text, value numeric, note text)
language sql immutable set search_path = public as $$
  select * from (values
    ('interest',      1.0::numeric, 'How much a post matching what the person likes counts'),
    ('fresh',         1.0, 'How much being new counts'),
    ('quality',       1.0, 'How much views, likes, reposts and saves count'),
    ('social',        0.8, 'Boost for posts by people who invited you, people you invited and people you are connected to'),
    ('luck',          0.7, 'A little randomness so the Feed is not always the same (changes once an hour)'),
    ('newpost',       0.5, 'Lift for brand-new posts that few people have seen yet, so they get tested'),
    ('trend_cold',    1.0, 'For brand-new students: how much what is trending counts'),
    ('skip_topic',    0.4, 'Penalty for a topic the person keeps scrolling past'),
    ('hide_author',   1.2, 'Penalty for an author whose post the person said "not interested" in'),
    ('integrity',     2.0, 'Penalty for posts many people hide'),
    ('author_repeat', 0.6, 'Variety: penalty each time the same author is already on the page'),
    ('topic_repeat',  0.3, 'Variety: penalty when the same topic was in the last two spots'),
    ('slots_trend',   1.0, 'Older-posts mix, regular students: trending in a topic they like'),
    ('slots_social',  1.0, 'Older-posts mix, regular students: people they know'),
    ('slots_similar', 2.0, 'Older-posts mix, regular students: liked by students with a similar taste'),
    ('slots_explore', 1.0, 'Older-posts mix, regular students: a topic they rarely see')
  ) as v(key, value, note)
$$;

insert into public.feed_weights (key, value, note) select d.key, d.value, d.note from public.feed_default_weights() d on conflict (key) do nothing;

create or replace function public.fw(p_key text, p_default numeric) returns numeric
language sql stable security definer set search_path = public
as $$ select coalesce((select value from public.feed_weights where key = p_key), p_default) $$;
revoke all on function public.fw(text, numeric) from public, anon, authenticated;

-- ── What people do (private, kept 30 days) ───────────────────────────────────
create table if not exists public.feed_signals (
  user_id uuid not null references public.profiles (id) on delete cascade,
  post_id uuid not null references public.feed_posts (id) on delete cascade,
  kind text not null check (kind in ('read', 'open', 'skip', 'hide')),
  n integer not null default 1,
  at timestamptz not null default now(),
  primary key (user_id, post_id, kind)
);
create index if not exists feed_signals_user_at on public.feed_signals (user_id, at desc);
create index if not exists feed_signals_post_kind on public.feed_signals (post_id, kind);
alter table public.feed_signals enable row level security;
revoke all on public.feed_signals from anon, authenticated;

-- Phone sends a small batch: [{"post":"<id>","kind":"read"}, ...]. Only the first time a person does something to a post teaches the Feed,
-- so repeating it cannot be used to push a topic.
create or replace function public.feed_signal(p_events jsonb) returns void
language plpgsql security definer set search_path = public
as $$
declare uid uuid := auth.uid(); e jsonb; pid uuid; k text; fresh boolean; tp text[]; n integer := 0;
begin
  if uid is null or p_events is null or jsonb_typeof(p_events) <> 'array' then return; end if;
  for e in select * from jsonb_array_elements(p_events) loop
    n := n + 1; exit when n > 40;
    begin pid := (e ->> 'post')::uuid; exception when others then continue; end;
    k := e ->> 'kind';
    continue when pid is null or k is null or k not in ('read', 'open', 'skip', 'hide');
    select p.topics into tp from public.feed_posts p where p.id = pid and p.deleted_at is null and p.author_id <> uid;
    continue when not found;
    insert into public.feed_signals (user_id, post_id, kind) values (uid, pid, k)
      on conflict (user_id, post_id, kind) do update set n = public.feed_signals.n + 1, at = now()
      returning (xmax = 0) into fresh;
    if fresh then
      if k = 'read' then perform public.bump_interest(uid, tp, 0.6);
      elsif k = 'open' then perform public.bump_interest(uid, tp, 1);
      elsif k = 'hide' then perform public.bump_interest(uid, tp, -2.5);
      end if;
    end if;
  end loop;
  if random() < 0.02 then delete from public.feed_signals where at < now() - interval '30 days'; end if;
end $$;

-- ── Helpers ──────────────────────────────────────────────────────────────────
-- 0 = knows the person well, 1 = knows nothing yet. Likes, reposts, saves, reads, opens and picked interests all count.
create or replace function public.feed_coldness(p_user uuid) returns numeric
language sql stable security definer set search_path = public
as $$
  select greatest(0, 1 - (
      (select count(*) from public.feed_contributions c where c.giver_id = p_user and c.undone_at is null)
    + (select count(*) from public.feed_reposts r where r.user_id = p_user)
    + (select count(*) from public.feed_saves v where v.user_id = p_user)
    + (select count(*) from public.feed_signals s where s.user_id = p_user and s.kind in ('read', 'open'))
    + 2 * (select count(*) from public.interest_picks k where k.user_id = p_user)
  )::numeric / 15.0)
$$;

-- People close to this person: who invited them, who they invited, who they are connected to.
create or replace function public.social_ids(p_user uuid) returns setof uuid
language sql stable security definer set search_path = public
as $$
  select i.referrer_id from public.invites i where i.referred_id = p_user
  union select i.referred_id from public.invites i where i.referrer_id = p_user
  union select c from public.connected_ids(p_user) c
$$;
revoke all on function public.feed_coldness(uuid), public.social_ids(uuid) from public, anon, authenticated;

-- Students whose taste is close to this person's (cosine of their topic points, 0 to 1).
create or replace function public.similar_users(p_user uuid, p_limit integer default 12) returns table (user_id uuid, sim numeric)
language sql stable security definer set search_path = public
as $$
  with raw as (
    select i.user_id u, i.topic, greatest(i.score * power(0.5, extract(epoch from (now() - i.updated_at)) / 86400.0 / 14), 0) s
      from public.user_interests i where i.updated_at > now() - interval '30 days'
    union all select k.user_id, k.topic, 4 from public.interest_picks k),
  v as (select u, topic, sum(s) s from raw group by u, topic),
  norm as (select u, sqrt(sum(s * s)) n from v group by u having sum(s * s) > 0),
  me as (select topic, s from v where u = p_user)
  select o.u, (sum(o.s * m.s) / (n.n * (select nn.n from norm nn where nn.u = p_user)))::numeric as sim
    from v o join me m on m.topic = o.topic join norm n on n.u = o.u
   where o.u <> p_user and exists (select 1 from norm where u = p_user)
   group by o.u, n.n
  having sum(o.s * m.s) / (n.n * (select nn.n from norm nn where nn.u = p_user)) >= 0.6
   order by 2 desc limit greatest(1, least(coalesce(p_limit, 12), 30))
$$;
revoke all on function public.similar_users(uuid, integer) from public, anon, authenticated;

-- Posts that are gaining attention (views, gives, reposts, saves) per hour of age, in the last p_days days.
create or replace function public.feed_trend_rows(p_days integer default 3) returns table (id uuid, author_id uuid, topics text[], created_at timestamptz, tr numeric)
language sql stable security definer set search_path = public
as $$
  select p.id, p.author_id, p.topics, p.created_at,
         (p.views + 5 * (select count(*) from public.feed_contributions c where c.post_id = p.id and c.undone_at is null and c.giver_id <> p.author_id)
          + 3 * (select count(*) from public.feed_reposts r where r.post_id = p.id)
          + 2 * (select count(*) from public.feed_saves v where v.post_id = p.id))::numeric
         / power(extract(epoch from (now() - p.created_at)) / 3600.0 + 2, 0.8) as tr
    from public.feed_posts p
   where p.deleted_at is null and p.expires_at > now() and p.reply_to is null
     and p.created_at > now() - make_interval(days => greatest(1, least(coalesce(p_days, 3), 30)))
$$;
revoke all on function public.feed_trend_rows(integer) from public, anon, authenticated;

-- ── The timeline ─────────────────────────────────────────────────────────────
-- Same page as before (the newest posts, so "load more" still works). Inside the page: score each post, then pick the order one spot at
-- a time so the same author or topic does not run on and on. Guests and the Snacktic-only view keep the plain order.
drop function if exists public.feed_list(integer, timestamptz, boolean);
create or replace function public.feed_list(p_limit integer default 20, p_before timestamptz default null, p_official boolean default false)
returns table (id uuid, author_id uuid, username text, avatar_url text, body text, images text[], created_at timestamptz, edited boolean, mine boolean,
               show_views boolean, shown_views integer, generated integer, my_given integer, can_undo boolean, claim_amount integer, claimed boolean, claim_open boolean, official boolean,
               repost_count integer, reply_count integer, my_reposted boolean, my_saved boolean,
               orig_id uuid, orig_username text, orig_avatar text, orig_body text, orig_images text[], orig_official boolean, orig_gone boolean, orig_parent boolean, ord integer)
language plpgsql security definer set search_path = public
as $$
declare
  ids uuid[] := '{}'; uid uuid := auth.uid(); cold numeric; soc uuid[]; skipped text[]; hid_auth uuid[];
  w_int numeric; w_fresh numeric; w_q numeric; w_soc numeric; w_luck numeric; w_new numeric; w_trend numeric; w_skip numeric; w_hide numeric; w_integ numeric; w_arep numeric; w_trep numeric;
  c_id uuid[]; c_sc numeric[]; c_au uuid[]; c_tp text[]; used boolean[]; n integer; j integer; best integer; bv numeric; v numeric;
  acount jsonb := '{}'; l1 text := null; l2 text := null; k integer;
begin
  if uid is null or coalesce(p_official, false) then
    select coalesce(array_agg(x.id order by x.created_at desc), '{}') into ids from (
      select p.id, p.created_at from public.feed_posts p
       where p.deleted_at is null and p.expires_at > now() and (p_before is null or p.created_at < p_before) and (not coalesce(p_official, false) or p.as_snacktic)
       order by p.created_at desc limit greatest(1, least(coalesce(p_limit, 20), 50))) x;
  else
    cold := public.feed_coldness(uid);
    select coalesce(array_agg(s), '{}') into soc from public.social_ids(uid) s;
    select coalesce(array_agg(t), '{}') into skipped from (
      select u.t from public.feed_signals s join public.feed_posts p on p.id = s.post_id, unnest(p.topics) u(t)
       where s.user_id = uid and s.kind = 'skip' and s.at > now() - interval '7 days'
       group by u.t having count(*) >= 3 and public.post_affinity(uid, array[u.t]) < 3) q;
    select coalesce(array_agg(distinct hp.author_id), '{}') into hid_auth
      from public.feed_signals s join public.feed_posts hp on hp.id = s.post_id where s.user_id = uid and s.kind = 'hide';
    w_int := public.fw('interest', 1.0); w_fresh := public.fw('fresh', 1.0); w_q := public.fw('quality', 1.0); w_soc := public.fw('social', 0.8);
    w_luck := public.fw('luck', 0.7); w_new := public.fw('newpost', 0.5); w_trend := public.fw('trend_cold', 1.0); w_skip := public.fw('skip_topic', 0.4);
    w_hide := public.fw('hide_author', 1.2); w_integ := public.fw('integrity', 2.0); w_arep := public.fw('author_repeat', 0.6); w_trep := public.fw('topic_repeat', 0.3);

    select array_agg(m.id order by m.rank desc), array_agg(m.rank order by m.rank desc), array_agg(m.author_id order by m.rank desc), array_agg(m.t1 order by m.rank desc)
      into c_id, c_sc, c_au, c_tp
      from (
        select c.id, c.author_id, c.topics[1] as t1,
               w_int * (1 - 0.5 * cold) * least(greatest(public.post_affinity(uid, c.topics), -6), 12) / 6.0
               + w_fresh * 1.0 / (1 + extract(epoch from (now() - c.created_at)) / 3600.0 / 24)
               + w_q * least(ln(1 + c.views + 5 * c.gives + 3 * c.reposts + 2 * c.saves), 4) / 8.0
               + w_trend * cold * least(ln(1 + (c.views + 5 * c.gives + 3 * c.reposts + 2 * c.saves) / power(extract(epoch from (now() - c.created_at)) / 3600.0 + 2, 0.8)), 3) / 3.0
               + w_soc * (0.5 + cold) * (case when c.author_id = any (soc) and not c.as_snacktic then 1 else 0 end)
               + w_new * (case when c.created_at > now() - interval '3 hours' and c.views < 10 then 1 else 0 end)
               + w_luck * ((abs(hashtext(c.id::text || uid::text || to_char(now(), 'YYYYMMDDHH24')))::numeric % 1000) / 1000.0)
               - w_skip * (case when c.topics && skipped then 1 else 0 end)
               - w_hide * (case when c.author_id = any (hid_auth) then 1 else 0 end)
               - w_integ * least(10.0 * c.hides / greatest(c.views, 10), 1) as rank
          from (select p.id, p.created_at, p.topics, p.views, p.author_id, p.as_snacktic,
                       (select count(*) from public.feed_contributions k where k.post_id = p.id and k.undone_at is null and k.giver_id <> p.author_id) as gives,
                       (select count(*) from public.feed_reposts r where r.post_id = p.id) as reposts,
                       (select count(*) from public.feed_saves v where v.post_id = p.id) as saves,
                       (select count(*) from public.feed_signals h where h.post_id = p.id and h.kind = 'hide') as hides
                  from public.feed_posts p
                 where p.deleted_at is null and p.expires_at > now() and (p_before is null or p.created_at < p_before)
                   and not exists (select 1 from public.feed_signals me where me.user_id = uid and me.post_id = p.id and me.kind = 'hide')
                 order by p.created_at desc limit greatest(1, least(coalesce(p_limit, 20), 50))) c) m;

    n := coalesce(array_length(c_id, 1), 0);
    if n > 0 then
      used := array_fill(false, array[n]);
      for k in 1..n loop
        best := 0; bv := -1e9;
        for j in 1..n loop
          continue when used[j];
          v := c_sc[j] - w_arep * coalesce((acount ->> c_au[j]::text)::integer, 0)
                       - w_trep * (case when c_tp[j] is not null and (c_tp[j] = l1 or c_tp[j] = l2) then 1 else 0 end);
          if v > bv then bv := v; best := j; end if;
        end loop;
        used[best] := true; ids := ids || c_id[best];
        acount := jsonb_set(acount, array[c_au[best]::text], to_jsonb(coalesce((acount ->> c_au[best]::text)::integer, 0) + 1));
        l2 := l1; l1 := c_tp[best];
      end loop;
    end if;
  end if;
  return query select * from public.feed_rows(ids) order by ord;
end;
$$;

-- ── The mix of older posts ───────────────────────────────────────────────────
-- Cold start: trending in topics (their picks first), people they know, one exploration post.
-- Regular: a few of what similar students liked, trending in a topic they like, people they know, one topic they rarely see.
-- Never a post they already saw, hid, or wrote. If a source has nothing, the others and plain popular posts fill the space.
drop function if exists public.feed_resurface(integer);
create or replace function public.feed_resurface(p_limit integer default 4)
returns table (id uuid, author_id uuid, username text, avatar_url text, body text, images text[], created_at timestamptz, edited boolean, mine boolean,
               show_views boolean, shown_views integer, generated integer, my_given integer, can_undo boolean, claim_amount integer, claimed boolean, claim_open boolean, official boolean,
               repost_count integer, reply_count integer, my_reposted boolean, my_saved boolean,
               orig_id uuid, orig_username text, orig_avatar text, orig_body text, orig_images text[], orig_official boolean, orig_gone boolean, orig_parent boolean, ord integer)
language plpgsql security definer set search_path = public
as $$
declare
  ids uuid[] := '{}'; uid uuid := auth.uid(); lim integer := greatest(0, least(coalesce(p_limit, 4), 8)); cold numeric := 1;
  n_tr integer; n_so integer; n_si integer; n_ex integer;
  a_tr uuid[] := '{}'; a_so uuid[] := '{}'; a_si uuid[] := '{}'; a_ex uuid[] := '{}'; picks text[] := '{}'; low text[] := '{}';
  soc uuid[] := '{}'; i integer;
begin
  if lim = 0 then return; end if;
  if uid is null then
    -- guests: the old rule, popular posts of the last two weeks, random among the best 25
    select coalesce(array_agg(y.id), '{}') into ids from (
      select s.id from (select t.id, t.tr from public.feed_trend_rows(14) t where t.created_at < now() - interval '6 hours' order by t.tr desc limit 25) s
       order by random() limit lim) y;
    return query select * from public.feed_rows(ids) order by ord;
    return;
  end if;
  cold := public.feed_coldness(uid);
  select coalesce(array_agg(s), '{}') into soc from public.social_ids(uid) s;
  select coalesce(array_agg(k.topic), '{}') into picks from public.interest_picks k where k.user_id = uid;
  -- the five topics this person has the fewest points in (exploration)
  select coalesce(array_agg(z.topic), '{}') into low from (
    select t.topic from (select distinct topic from public.topic_words) t order by public.post_affinity(uid, array[t.topic]) asc, random() limit 5) z;

  if cold >= 0.6 then
    n_tr := greatest(1, round(lim * 0.5)); n_so := greatest(1, round(lim * 0.34)); n_si := 0; n_ex := greatest(0, lim - n_tr - n_so);
  else
    n_si := round(lim * public.fw('slots_similar', 2) / nullif(public.fw('slots_similar', 2) + public.fw('slots_trend', 1) + public.fw('slots_social', 1) + public.fw('slots_explore', 1), 0));
    n_tr := round(lim * public.fw('slots_trend', 1) / nullif(public.fw('slots_similar', 2) + public.fw('slots_trend', 1) + public.fw('slots_social', 1) + public.fw('slots_explore', 1), 0));
    n_so := round(lim * public.fw('slots_social', 1) / nullif(public.fw('slots_similar', 2) + public.fw('slots_trend', 1) + public.fw('slots_social', 1) + public.fw('slots_explore', 1), 0));
    n_ex := greatest(0, lim - n_si - n_tr - n_so);
  end if;

  -- similar students' picks (gives, reposts, saves in the last 10 days, weighted by how alike the students are)
  if n_si > 0 then
    select coalesce(array_agg(z.id), '{}') into a_si from (
      select p.id from (
        select e.post_id, sum(su.sim) as sc from public.similar_users(uid, 12) su
          join (select c.giver_id u, c.post_id from public.feed_contributions c where c.undone_at is null and c.created_at > now() - interval '10 days'
                union all select r.user_id, r.post_id from public.feed_reposts r where r.created_at > now() - interval '10 days'
                union all select v.user_id, v.post_id from public.feed_saves v where v.created_at > now() - interval '10 days') e on e.u = su.user_id
         group by e.post_id) h
        join public.feed_posts p on p.id = h.post_id
       where p.deleted_at is null and p.expires_at > now() and p.reply_to is null and p.author_id <> uid
         and not exists (select 1 from public.feed_views w where w.post_id = p.id and w.viewer_id = uid)
         and not exists (select 1 from public.feed_signals g where g.user_id = uid and g.post_id = p.id and g.kind = 'hide')
       order by h.sc desc, random() limit n_si) z;
  end if;

  -- trending, one per topic (the person's picks and strongest topics first), best of the last 3 days
  if n_tr > 0 then
    select coalesce(array_agg(z.id order by z.pri desc, z.tr desc), '{}') into a_tr from (
      select distinct on (u.tp) t.id, t.tr, (case when u.tp = any (picks) then 2 else 0 end) + least(public.post_affinity(uid, array[u.tp]), 6) / 6.0 as pri
        from public.feed_trend_rows(3) t join public.feed_posts p on p.id = t.id and p.author_id <> uid and not p.as_snacktic
        cross join lateral unnest(t.topics) u(tp)
       where not exists (select 1 from public.feed_views w where w.post_id = t.id and w.viewer_id = uid)
         and not exists (select 1 from public.feed_signals g where g.user_id = uid and g.post_id = t.id and g.kind = 'hide')
       order by u.tp, t.tr desc) z
     limit n_tr;
  end if;

  -- people they know (not Snacktic posts), last 10 days
  if n_so > 0 and coalesce(array_length(soc, 1), 0) > 0 then
    select coalesce(array_agg(z.id), '{}') into a_so from (
      select t.id from public.feed_trend_rows(10) t join public.feed_posts p on p.id = t.id
       where t.author_id = any (soc) and not p.as_snacktic and t.author_id <> uid
         and not exists (select 1 from public.feed_views w where w.post_id = t.id and w.viewer_id = uid)
         and not exists (select 1 from public.feed_signals g where g.user_id = uid and g.post_id = t.id and g.kind = 'hide')
       order by t.tr desc, random() limit n_so) z;
  end if;

  -- one topic they rarely see
  if n_ex > 0 then
    select coalesce(array_agg(z.id), '{}') into a_ex from (
      select t.id from public.feed_trend_rows(7) t join public.feed_posts p on p.id = t.id
       where t.topics && low and p.author_id <> uid and not p.as_snacktic
         and not exists (select 1 from public.feed_views w where w.post_id = t.id and w.viewer_id = uid)
         and not exists (select 1 from public.feed_signals g where g.user_id = uid and g.post_id = t.id and g.kind = 'hide')
       order by t.tr desc, random() limit n_ex) z;
  end if;

  -- interleave: similar, trending, people, explore, similar, ...
  for i in 1..lim loop
    if i <= coalesce(array_length(a_si, 1), 0) and not (a_si[i] = any (ids)) then ids := ids || a_si[i]; end if;
    if i <= coalesce(array_length(a_tr, 1), 0) and not (a_tr[i] = any (ids)) then ids := ids || a_tr[i]; end if;
    if i <= coalesce(array_length(a_so, 1), 0) and not (a_so[i] = any (ids)) then ids := ids || a_so[i]; end if;
    if i <= coalesce(array_length(a_ex, 1), 0) and not (a_ex[i] = any (ids)) then ids := ids || a_ex[i]; end if;
  end loop;

  -- fill the rest with popular posts they have not seen
  if coalesce(array_length(ids, 1), 0) < lim then
    select ids || coalesce(array_agg(z.id), '{}') into ids from (
      select t.id from public.feed_trend_rows(14) t
       where t.created_at < now() - interval '6 hours' and t.author_id <> uid and not (t.id = any (ids))
         and not exists (select 1 from public.feed_views w where w.post_id = t.id and w.viewer_id = uid)
         and not exists (select 1 from public.feed_signals g where g.user_id = uid and g.post_id = t.id and g.kind = 'hide')
       order by t.tr desc limit 25) z;
  end if;
  ids := ids[1:lim];
  return query select * from public.feed_rows(ids) order by ord;
end;
$$;

revoke all on function public.feed_signal(jsonb) from public, anon;
grant execute on function public.feed_signal(jsonb) to authenticated;
revoke all on function public.feed_list(integer, timestamptz, boolean), public.feed_resurface(integer) from public;
grant execute on function public.feed_list(integer, timestamptz, boolean), public.feed_resurface(integer) to anon, authenticated;

-- ── Owner: the Feed brain page ───────────────────────────────────────────────
create or replace function public.owner_feed_weights() returns table (key text, value numeric, note text, def numeric)
language plpgsql stable security definer set search_path = public
as $$
begin
  if not coalesce(public.is_owner(), false) then raise exception 'Owner only'; end if;
  return query select d.key, coalesce(w.value, d.value), d.note, d.value from public.feed_default_weights() d left join public.feed_weights w on w.key = d.key order by d.key;
end $$;

create or replace function public.owner_set_feed_weight(p_key text, p_value numeric) returns void
language plpgsql security definer set search_path = public
as $$
begin
  if not coalesce(public.is_owner(), false) then raise exception 'Owner only'; end if;
  if not exists (select 1 from public.feed_default_weights() d where d.key = p_key) then raise exception 'Unknown setting'; end if;
  if p_value is null or p_value < 0 or p_value > 10 then raise exception 'Use a number from 0 to 10'; end if;
  insert into public.feed_weights (key, value) values (p_key, p_value) on conflict (key) do update set value = excluded.value;
end $$;

create or replace function public.owner_reset_feed_weights() returns void
language plpgsql security definer set search_path = public
as $$
begin
  if not coalesce(public.is_owner(), false) then raise exception 'Owner only'; end if;
  delete from public.feed_weights;
  insert into public.feed_weights (key, value, note) select d.key, d.value, d.note from public.feed_default_weights() d;
end $$;

-- A plain health report: what people do, what supply and demand look like by topic, which posts get hidden.
create or replace function public.owner_feed_brain() returns jsonb
language plpgsql stable security definer set search_path = public
as $$
declare r jsonb;
begin
  if not coalesce(public.is_owner(), false) then raise exception 'Owner only'; end if;
  select jsonb_build_object(
    'signals', coalesce((select jsonb_object_agg(kind, c) from (select kind, count(*) c from public.feed_signals where at > now() - interval '7 days' group by kind) q), '{}'::jsonb),
    'people', jsonb_build_object(
      'total', (select count(*) from public.profiles p where p.role not in ('owner', 'vendor') and not coalesce(p.suspended, false)),
      'learning', (select count(distinct user_id) from public.user_interests where updated_at > now() - interval '14 days'),
      'picked', (select count(distinct user_id) from public.interest_picks)),
    'posts30', (select count(*) from public.feed_posts where deleted_at is null and created_at > now() - interval '30 days'),
    'untagged30', (select count(*) from public.feed_posts where deleted_at is null and created_at > now() - interval '30 days' and topics = '{}'),
    'topics', coalesce((select jsonb_agg(jsonb_build_object('topic', t.topic, 'words', t.words, 'posts', coalesce(s.posts, 0), 'interest', coalesce(round(d.pts), 0)) order by coalesce(s.posts, 0) desc)
       from (select topic, count(*) words from public.topic_words group by topic) t
       left join (select u.t topic, count(*) posts from public.feed_posts p, unnest(p.topics) u(t) where p.deleted_at is null and p.created_at > now() - interval '30 days' group by u.t) s on s.topic = t.topic
       left join (select topic, sum(greatest(score * power(0.5, extract(epoch from (now() - updated_at)) / 86400.0 / 14), 0)) pts from public.user_interests group by topic) d on d.topic = t.topic), '[]'::jsonb),
    'hidden', coalesce((select jsonb_agg(jsonb_build_object('id', h.post_id, 'text', left(p.body, 70), 'hides', h.c) order by h.c desc)
       from (select post_id, count(*) c from public.feed_signals where kind = 'hide' and at > now() - interval '30 days' group by post_id order by 2 desc limit 5) h
       join public.feed_posts p on p.id = h.post_id), '[]'::jsonb)
  ) into r;
  return r;
end $$;

-- Topic words: the plain word list the Feed uses to tag posts. A word belongs to one topic.
create or replace function public.owner_topic_words() returns table (topic text, words text[])
language plpgsql stable security definer set search_path = public
as $$
begin
  if not coalesce(public.is_owner(), false) then raise exception 'Owner only'; end if;
  return query select w.topic, array_agg(w.word order by w.word) from public.topic_words w group by w.topic order by w.topic;
end $$;

create or replace function public.owner_add_topic_words(p_topic text, p_words text) returns integer
language plpgsql security definer set search_path = public
as $$
declare n integer;
begin
  if not coalesce(public.is_owner(), false) then raise exception 'Owner only'; end if;
  if not exists (select 1 from public.topic_words where topic = p_topic) then raise exception 'Pick one of the existing topics'; end if;
  with w as (
    select distinct lower(trim(x)) as word from regexp_split_to_table(coalesce(p_words, ''), '[,\n;]+') x
     where trim(x) ~ '^[A-Za-z0-9-]{2,30}$' limit 500)
  insert into public.topic_words (word, topic) select word, p_topic from w
    on conflict (word) do update set topic = excluded.topic;
  get diagnostics n = row_count;
  return n;
end $$;

create or replace function public.owner_remove_topic_word(p_word text) returns void
language plpgsql security definer set search_path = public
as $$
begin
  if not coalesce(public.is_owner(), false) then raise exception 'Owner only'; end if;
  delete from public.topic_words where word = lower(trim(p_word));
end $$;

-- Tag posts again after changing words (last 60 days). Returns how many posts changed.
create or replace function public.owner_retag_posts() returns integer
language plpgsql security definer set search_path = public
as $$
declare n integer;
begin
  if not coalesce(public.is_owner(), false) then raise exception 'Owner only'; end if;
  update public.feed_posts set topics = public.post_topics(body) where created_at > now() - interval '60 days' and topics is distinct from public.post_topics(body);
  get diagnostics n = row_count;
  return n;
end $$;

revoke all on function public.owner_feed_weights(), public.owner_set_feed_weight(text, numeric), public.owner_reset_feed_weights(), public.owner_feed_brain(),
  public.owner_topic_words(), public.owner_add_topic_words(text, text), public.owner_remove_topic_word(text), public.owner_retag_posts() from public, anon;
grant execute on function public.owner_feed_weights(), public.owner_set_feed_weight(text, numeric), public.owner_reset_feed_weights(), public.owner_feed_brain(),
  public.owner_topic_words(), public.owner_add_topic_words(text, text), public.owner_remove_topic_word(text), public.owner_retag_posts() to authenticated;
notify pgrst, 'reload schema';
