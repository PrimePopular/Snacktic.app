# Speed and capacity ideas (from the videos John Paul sent)

Order of work: 1) run the stress tests (docs/LOAD_TEST.md, both scripts) and write the numbers down. 2) Do the items below. 3) Run the same tests again.

## Applies to us now
- Optimistic UI (update the screen first, undo if it fails): done for save and repost in 139. Next: the heart.
- Lazy load pictures: done. Lazy load pages: done in 139.
- Indexes on every column we sort or filter by: audit supabase/*.sql (feed_posts created_at, author_id, reply_to; feed_contributions post_id; points_transactions user_id).
- Cache what rarely changes (settings, rewards list, menus): keep in memory for a few minutes in the app.
- Fewer requests: batch the start-up calls into one function; poll less (done: 90 s).
- Find the real slow part: time each function in Supabase (Reports, Query performance) before changing anything.
- Capacity maths (peak = 5x average) once the test gives requests per second.

## Applies later
- CDN for pictures (Cloudflare in front of Storage or R2): fixes the monthly transfer limit.
- Webhooks instead of asking again and again: push notifications and any future payment or vendor events.
- Queue for slow jobs (pool settle, expiry): run on a schedule, not when a student opens the app.
- Read replica / bigger Supabase compute: only when the test shows the database is the limit.

## Does not apply (and what to do instead)
- Rust / assembly / io_uring servers: we do not run a server. Supabase and Cloudflare run it. The lesson is the same: fewer round trips, batching, small memory per user.
- Own load balancer and health checks: Cloudflare already does this for the site.
- Sharding: far beyond our size.
- Separate app and marketing subdomains, SPF/DKIM/DMARC, sitemap: do when we send our own emails and have a marketing site.
