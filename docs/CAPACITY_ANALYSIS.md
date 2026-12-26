# Capacity analysis (25 Dec 2026, from live-site HAR captures and the k6 load tests)

## What one screen costs (Supabase only, wire bytes, one signed-in session, cache as it was)
| Screen | API requests | API data | Pictures | Picture data |
|---|---|---|---|---|
| Home | 43 (5 min, incl. idle checks) | 50 KB | 11 | 1,047 KB |
| Discover | 29 | 37 KB | 2 | 260 KB |
| Feed | 17 | 16 KB | 9 | 574 KB |
| Rewards | 25 | 25 KB | 11 | 973 KB |
| Games | 36 (2 min) | 37 KB | 15 | 1,167 KB |
| Profile | 20 | 10 KB | 0 | 0 |
26 different pictures overall: 1,979 KB (average 76 KB, largest 190 KB). The same picture shows on several screens and the phone keeps it for a year.
Each API request costs about 0.7 KB of headers even when the answer is tiny, so the number of requests matters as much as the size of answers.

## Per student (today)
- Returning student, one day: about 390 KB (range 200 to 600). API about 130 KB for Home, Feed and one more screen, idle checks about 30 KB, about 3 new pictures about 230 KB.
- New student, first session: about 2.15 MB (API tour 175 KB, 26 pictures 1,979 KB).
- App code (Cloudflare, free for us, but it is the student's own mobile data): about 1.3 MB on first open, then cached.

## Free plan limit (5 GB a month of Supabase data)
| | Per returning student per day | Daily active students the free plan covers |
|---|---|---|
| Today | 390 KB | about 430 |
| After update 140 | about 185 KB | about 900 |
| 140 plus pictures served by Cloudflare | about 110 KB | about 1,500 |
| Same, plus fewer requests | about 60 KB | about 2,800 |
Pro plan (250 GB) is 50 times each of these. New students are extra: 2.15 MB each today (1,000 new students = 2.1 GB).

## Server speed limit (k6): about 127 requests per second on the free plan; broke between 1,000 and 3,000 simulated students.
A real session makes about 100 requests in 5 minutes, so about 380 students (range 300 to 600) can be active at the same moment today, about 600 after update 140.

## Problems and fixes (biggest first)
1. Home loads all 11 event pictures at full size. Fix: small preview pictures (about 25 KB), load only what is on screen.
2. About 12 small housekeeping calls on every screen (touch_device, claim_tour_steps, page_x_track, page_x_appear, anon_status, bonus_status, vendor_reward_ids, daily_login_status, my_special_badges, behaviour...). Fix: one "app start" call, remembered for 5 minutes.
3. Same question asked twice or three times at once (reward_settings x3, rewards x2, news, billboard, settings...). Fix: share one answer for 1 minute.
4. news_items is 25 KB on Home and rewards 8 KB twice. Fix: only the columns the card shows.
5. Play Together asks for the board every 1.2 s (about 100 requests a minute per match). Fix: pushed moves (Realtime), slower fallback.
6. feed_settle is called by the phone on every Feed visit. Fix: run it on a schedule on the server.
7. Feed: 20 posts per page. Fix: 10, lighter rows, one-minute memory in the phone.
8. First open downloads 1.3 MB of app files: base.png 310 KB and yummy.png 218 KB are far too big for what they show. Fix: WebP, resized (about 40 KB each).
9. Plan: pictures through Cloudflare (cache in front of storage) so they stop using the Supabase allowance.
