-- For the TEST project only. Adds 60 sample posts (and some replies) from the first student account, so the Feed has something to load.
insert into public.feed_posts (author_id, body, created_at)
select p.id, 'Test post number ' || g || '. Anyone selling a calculator near the main gate?', now() - (g || ' minutes')::interval
from (select id from public.profiles order by id limit 1) p, generate_series(1, 60) g;

insert into public.feed_posts (author_id, body, reply_to)
select author_id, 'A test reply.', id from public.feed_posts where body like 'Test post number %' order by created_at desc limit 10;
