# Turning the news on (one time, about 20 minutes)

Until this is done the app shows no news at all, and nothing breaks. The News page, the Home stories and the like buttons are already
in the app. They only need stories to show. (Why only YouTube and news sites: see `docs/NEWS_SOURCES.md`.)

## 1. Database
Supabase → SQL Editor → run `supabase/025_news_and_announcements.sql` once. (Update 058 and earlier SQL files should already be run.)

## 2. A YouTube key (free)
1. Go to console.cloud.google.com, create a project called Snacktic.
2. APIs and Services → Library → search "YouTube Data API v3" → Enable.
3. APIs and Services → Credentials → Create credentials → API key. Copy it.

## 3. Choose your news sites
Each site publishes an "RSS feed" address. Open each address below in a browser first. If it shows text full of tags instead of an error, it works.
Examples that are commonly available (confirm each one before using it):
- https://punchng.com/feed/
- https://www.vanguardngr.com/feed/
- https://www.premiumtimesng.com/feed
- https://feeds.bbci.co.uk/news/world/africa/rss.xml
Join the ones you want with commas, no spaces. You can change the list any time.

## 4. The fetcher
1. Supabase → Edge Functions → Create a function named `fetch-news`.
2. Paste in the whole of `supabase/functions/fetch-news/index.ts` and deploy.
3. Functions → Secrets, add:
   - `NEWS_SECRET` = any long random text (keep a copy)
   - `YOUTUBE_API_KEY` = the key from step 2
   - `NEWS_RSS_FEEDS` = your comma separated list from step 3
   - optional `YOUTUBE_REGION` = NG
4. Turn **off** "Verify JWT" for this function (it is protected by `NEWS_SECRET` instead).

## 5. Run it every 30 minutes
Use the same scheduler you set up for push notifications. Call the function's address with the header `x-news-secret: <your secret>`.
To test straight away, send that one request by hand. The answer should be `{"ok":true,"saved":N}`.

## 6. Check
Open the app → Home, scroll: a story appears after the 5th card with a "More news and updates" card. Admin → News shows what was fetched
and lets you hide a story.
