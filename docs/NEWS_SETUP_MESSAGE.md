# Message to send to whoever sets up the news (copy everything below the line)

---

Hi! Please set up the news fetcher for Snacktic. It takes about 20 minutes and I will send you the project folder. Everything is free.
You will use two websites: Google Cloud (a YouTube key) and Supabase (where Snacktic's database already lives, I'll add you if needed).

**1. Database (2 minutes)**
Supabase → SQL Editor → open the file `supabase/025_news_and_announcements.sql` from the project, paste it all, press Run.
It says "Success". (Safe to run twice.)

**2. YouTube key (5 minutes)**
Go to console.cloud.google.com. Create a project called Snacktic. Open "APIs and Services" → "Library" → search "YouTube Data API v3" → Enable.
Then "Credentials" → "Create credentials" → "API key". Copy the key somewhere safe.

**3. News sites (5 minutes)**
Open each address in a browser. If you see a page of text and tags (not an error), it works:
- https://punchng.com/feed/
- https://www.vanguardngr.com/feed/
- https://www.premiumtimesng.com/feed
- https://feeds.bbci.co.uk/news/world/africa/rss.xml
Keep the ones that work. Join them with commas and no spaces. That is the list.

**4. The fetcher (5 minutes)**
Supabase → Edge Functions → New function → name it exactly `fetch-news`.
Paste the whole of `supabase/functions/fetch-news/index.ts`. Deploy.
In the function's settings, turn OFF "Verify JWT". Then add these Secrets:
- `NEWS_SECRET` = a long random text, e.g. 40 random letters and numbers (send it to me)
- `YOUTUBE_API_KEY` = the key from step 2
- `NEWS_RSS_FEEDS` = the comma list from step 3
- `YOUTUBE_REGION` = NG

**5. Test it**
Send one request to the function's address with the header `x-news-secret: <the secret>`.
(Easiest: Supabase → the function → "Test", or a free tool like reqbin.com.) The answer should look like `{"ok":true,"saved":40}`.
If it says "Not allowed", the secret is wrong. If saved is 0, the YouTube key or feed list is wrong.

**6. Every 30 minutes**
Make that same request every 30 minutes, the same way the push notifications are already scheduled
(Supabase → Integrations → Cron, or the same scheduler used for push). Send me a screenshot when done.

Then open the Snacktic app, scroll the Home page, and check that stories appear and the News page works.
Thank you!
