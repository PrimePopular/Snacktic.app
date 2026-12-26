-- For the TEST project only. Replaces any earlier sample posts with 1,000 posts and 150 replies from the first student account.
delete from public.feed_posts where body like 'Test post number %' or body = 'A test reply.';

insert into public.feed_posts (author_id, body, created_at)
select p.id, 'Test post number ' || g || '. Anyone selling a calculator near the main gate? Also looking for a used mattress.', now() - (g * 3 || ' minutes')::interval
from (select id from public.profiles order by id limit 1) p, generate_series(1, 1000) g;

insert into public.feed_posts (author_id, body, reply_to)
select author_id, 'A test reply.', id from public.feed_posts where body like 'Test post number %' order by created_at desc limit 150;

select count(*) as posts_now from public.feed_posts;
