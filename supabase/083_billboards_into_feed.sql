-- 083: the old Billboard posts move into the feed as Snacktic posts.
-- Run after 082. Safe to run twice (each Billboard post is copied once).
--  * Pictures stay where they are. They are saved on the new post with the prefix "pic:" so the app knows where to find them.
--  * A link, if there was one, is added to the end of the text. Video posts keep their text only.
--  * The new posts show as written by Snacktic, with no author.

alter table public.feed_posts add column if not exists source_billboard uuid unique;

insert into public.feed_posts (author_id, body, images, as_snacktic, created_at, expires_at, source_billboard)
select coalesce(b.created_by, (select id from public.profiles where role = 'owner' order by created_at limit 1)),
       btrim(concat_ws(E'\n\n', nullif(b.title, ''), nullif(b.body, ''), nullif(b.link_url, ''))),
       coalesce((select array_agg('pic:' || i) from (select i from unnest(b.images) as i limit 4) t), '{}'),
       true, b.publish_at, greatest(coalesce(b.expires_at, b.publish_at + interval '60 days'), now() + interval '30 days'), b.id
  from public.billboard_posts b
 where b.status = 'published' and b.publish_at <= now() and (b.expires_at is null or b.expires_at > now())
   and coalesce((select id from public.profiles where id = coalesce(b.created_by, (select id from public.profiles where role = 'owner' order by created_at limit 1))), null) is not null
   and (btrim(concat_ws('', b.title, b.body, b.link_url)) <> '' or coalesce(array_length(b.images, 1), 0) > 0)
on conflict (source_billboard) do nothing;
notify pgrst, 'reload schema';
