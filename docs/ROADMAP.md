# Roadmap and decisions

The single place that records what is built, what is next, and the rules the owner has decided.
Update it whenever a decision changes.

## Built
Accounts (nickname, WhatsApp number optional, forgot password), Home feed that adapts to each student,
Discover (events, places with maps, news, search and filters), Games page with the central points API,
Rewards (items with pictures, orders), gifting in Profile with daily receiving limits, admin dashboard
(news, events, places, categories, rewards and orders, students, team, points and limits, game points),
account suspension, start-up animation, installable app and offline copies of public lists.

## Earlier plan (all of it is built or replaced; kept for history. The current plan is `docs/REWARDS_PLAN.md`)
1. ~~**Ads**~~ **Built (update 011).** Owner-only admin section. Ads show in the Home feed tagged "Ad", never first,
   never second, never back to back. The database pays 0 to 5 points (owner sets it per ad), once per student per ad.
2. ~~**Shops** in Discover~~ **Built (update 011).** Shops with address, hours, phone, partner products and a
   "Near me" sort. **Maps:** no map is loaded inside the app any more. Places, shops and events have an
   "Open in Google Maps" button (free, no key). Still to do: a "you are near a shop with this product" card.
   Products sold by Snacktic itself are dropped: the products here are partner products shops pay to show.
3. ~~**Find a Friend**~~ **Built (update 012):** owner starts, stops and pays prizes from the admin; in-app messages (bell in the top bar) tell a student they were found. Real phone push notifications (Web Push) are a later batch. Original notes:
   - Students tap Join and get a personal QR code.
   - Scanning someone's code pays the scanner (points per scan set by the owner).
   - Each code can be scanned once only. If A scanned B, B cannot scan A back; B should find someone else.
   - The person scanned gets an in-app message: "You've been found! Now go find a friend."
   - A list of friends found, and a leaderboard of who found the most; top finders get prize points.
   - A "Find a Friend is live" tag appears on every main screen while it runs; the page and tag exist only
     while it is live, and it resets afterwards. Joining it brings new people into the app.
4. **Notifications** inside the app (the "you've been found" message and others).
5. **News vs Announcements** switch; **nudge cards** between sections ("check out Rewards", "see new
   events"); cards for games, products and campaigns in the Home feed.
6. **Trivia** question bank in the admin, and the real games (the owner sends them).
7. **Profile** extras: profile picture, notification preferences; account deletion later.
8. **UI polish last**, with a workflow for it. Weather card and daily prayer times are later ideas (check the
   free weather service's terms for commercial use first).

## Rules
- Only the owner can: change points, suspend or restore accounts, see the Students list, manage the team and
  game points. Helper admins handle content, reward items and orders (they see buyer nickname, WhatsApp
  number and email on orders only).
- A student can receive at most N gifts and M points per day (owner sets N and M; starting values 3 and 50).
- Orders: buying a reward spends points and tells the student an agent will contact them on WhatsApp; the
  team delivers in person at school. Items are physical.
- Collect only what is needed. Phone number is optional at sign-up and required when ordering.


## Update 014: the first two games
- **Crumbly** (number merging) and **Crumb Quest** (word game) are in the Games page, slots 1 and 2. Their pages are in `public/games/` and run inside the app. They only report results; the database pays.
- Daily challenges: first try each day free, retries cost Crumb Points (default 30, owner sets it in Admin, Game challenges). A try must be started on the server (`start_game_attempt`) and pays once.
- Crumbly Classic pays one-time score milestones (default 5,000: 10, 10,000: 20, 20,000: 30; editable). Crumbly Daily pays by score up to 150 a day. Crumb Quest Daily Quest pays per level cleared (5, 8, 10, 12, 14, 16, 18, 20, 22, 25 = 150). Crumb Quest Classic Bake pays a few points a day.
- Run `supabase/014_game_challenges.sql`. All numbers are editable in the admin (Game points, Game challenges).
- Known weakness: scores are produced by the game running on the phone. The database caps the score, the time and the daily total, but a determined cheater could still send a high but possible score.
- Still to do: the third game (5 stages), the trivia bank (on hold), ad-based retries (maybe later, switchable).


## Update 015
- Rewards have a stock count (empty = unlimited). Two students can no longer buy the last one; cancelling an order puts it back.
- Third game: Cookie Wall Race (slot 3). Levels 1 to 3 casual, levels 4 and 5 daily challenges with a paid retry. Run `supabase/015_stock_prefs_cookie_wall.sql`.
- A lost or empty daily try now always uses up the try.
- Notifications: students choose weather, prayer, games and new rewards. The owner switches prayer and games on in Admin, Daily notifications. Setup: docs/PUSH_SETUP.md.
- "A new version is ready" banner and docs/UPDATING.md.

## Update 016 (bug fixes, batch A and B)
- Crumb Quest no longer has its own crumbs or the free 100. Its balance is the student's real Crumb Points, sent by the app. Hints are bought through the database (`spend_game_item`): charged once, never twice, nothing taken if it fails. Hint prices: Admin, Game challenges.
- Game progress (levels, best scores, hint bank, settings) is saved in the database and restored before a game opens. Daily challenge state is handled by the server and is not copied.
- A running game is full screen, with a slim bar (Leave game and the Crumb Points). The page behind it does not scroll.
- The result of a game appears over the game. Daily challenges show Retry (not Play again).
- Crumb Quest touch dragging: pointer capture on the letter wheel, no text selection or long-press menu, page scrolling locked while a game runs. Needs checking on a real phone.
- Crumbly daily limit is back to the original 3 minutes. The "boxes already on the board" in the daily is the game's own design (`preRows: 2` in the original file).
- Run `supabase/016_game_items_and_progress.sql`.
- Next: delivery locations (GOUNI only), Find a Friend as a referral link, Support and Feedback, compact game cards, UI polish.

## Update 017 (testing feedback)
- Game result is a pop-up over the game. Play again and Retry go straight back into the same mode (no picker). A daily retry asks before charging.
- Cookie Wall Race keeps its own original screens. Levels 4 and 5 ask the app for permission to start (first try free, retries cost points).
- Crumb Quest: the game's own points pill, Home button and logo are hidden inside Snacktic (one Crumb Points display, in the bar). Wording says Crumb Points.
- Crumbly: no exact time shown in the instructions.
- Classic modes have no replay limit: Crumb Quest Classic Bake now pays one-time level milestones. Fixed-amount rules no longer show a maximum score.
- Ads: a feed with only 2 cards still shows an ad at the end.
- Weather uses each student's own place (phone location or a searched place), campus only as the fallback.
- Rewards have a Delete button. Auto cleanup of finished orders and old data (Admin, Storage cleanup). Run `supabase/017_cleanup_and_classic_rules.sql`.
- Next: scheduled notifications with times set in the admin and weather per student's place, delivery locations, Find a Friend as a referral link, Support and Feedback, a 3,000-student capacity review.

## Update 018 (ebooks, ad retries, Support)
- Ebooks: Admin, Rewards: choose "An ebook or digital item" and paste a link to the book (for example Google Drive, sharing set to anyone with the link). Students buy with Crumb Points and get the link at once; it stays in Profile, My activity, My ebooks. Links are kept where students cannot read them before buying. No file is stored in Supabase, so it uses no storage.
- Rewards is a market: tabs for Items and Ebooks (swipe sideways to change), compact cards, the list grows as you scroll, ads between the cards. Activity, orders and ebooks moved to Profile and open on tap.
- Ads also appear in Discover (events, places, shops).
- Retrying a daily challenge: watch an ad for 15 seconds (free) or pay Crumb Points. At most 5 retries a day (owner can change it per game in Admin, Game challenges). No ads available: Crumb Points only.
- Support and Feedback: Profile (and Guest profile) to /support: report a bug, request a feature or an update, email or WhatsApp. Reports go to Admin, Feedback with a status. The owner gets a message in the bell for each one. Contacts are editable in Admin, Feedback.
- Ended events are deleted (with their pictures) whenever an admin opens the dashboard. Find a Friend events can be deleted.
- Run `supabase/018_ebooks_ad_retries_feedback.sql`.
- Next: notifications whose times the owner sets, weather per student's place, delivery restricted to Godfrey Okoye University, Find a Friend as a referral link, a 3,000 student capacity review.


## Update 022
- Deleting a reward no longer fails when it has orders: orders keep their own copy of the reward name. The owner can also remove a handed-over order straight away (Rewards, Recent handled orders, Remove).
- Delivery: physical rewards can only be ordered for an approved place (right now Godfrey Okoye University). The notice shows before the order, the server refuses other places, students can ask for a new place, and the owner manages places in Admin, Delivery places.
- Find a Friend is an invite link: the QR code is a normal web address with the player's code. Anyone can scan it with their normal camera. When the person signs up or signs in, the inviter earns the points. Each person counts for one inviter (the first), nobody can invite themselves, and there is a limit per inviter (50 by default). The in-app scanner is gone.
- Whenever someone receives points (a gift or points from the team) they get a message, and their balance on top refreshes (it also refreshes by itself every 45 seconds).
- Weather: the card now follows the student's own location automatically and describes the whole day with advice (umbrella, light clothes, jacket), using real sunshine and cloud data. Points history now has names for game retries and hint purchases.
- Install: every phone now shows how to install (Android menu steps when Chrome does not offer a button, and four clear steps for iPhone).
- Run `supabase/019_delivery_referrals_orders.sql`.
- Still to do: notifications whose time the owner sets (with the daily weather message for each student's place, using the same outlook), the Jumia-style Rewards look, Crumb Quest layout, a 3,000 student capacity review.

## Update 023
- WhatsApp numbers get the Nigeria country code (+234) by default. A number typed as 0903 300 0131, 9033000131 or +234 903 300 0131 all become +2349033000131 when saved, and the WhatsApp button in Rewards orders works for every number (old numbers that start with 0 too). A number typed with another country's + code is kept as it is.

## Update 024
- Notifications: the owner sets what is sent and exactly when (Admin, Daily notifications): weather, prayer (with the school link), games reminder and custom messages, each with time, repeat (daily, weekdays, weekends), start and end dates and how long it stays valid. One function (`supabase/functions/push`) does everything; setup is in docs/PUSH_SETUP.md and needs no command line. Run `supabase/020_scheduled_notifications.sql`.
- Weather notification is written for each student's own place (about 10 km), with advice, using the same rules as the card in the app. Students who have not shared a place get the campus weather.
- Retrying a daily challenge is by watching an ad. With no ad available students are told so. The owner can retry freely (to test). Retry limit per day is still editable.
- Ads: metrics (views, taps, last 7 days) per ad in Admin, Ads; ads also appear between game cards, in the game chooser and on the game result pop-up.
- Game cards are compact (name and Play).
- Rewards has a "Just added" rail and bolder prices.
- docs/CAPACITY.md reviews the 3,000 student question.

## Update 025
- Notifications are on by default: every kind starts switched on for everyone, and right after signing in a friendly card asks once to allow them on the phone (one tap). "Not now" asks again after a week. A phone only allows notifications after the student says yes once, so this cannot be skipped entirely.

## Update 026 (launch preparation)
- Merged your fixes to feed.css and home.css (cards can no longer stretch the page sideways).
- Privacy notice rewritten to be true for everything the app now does (ads, location, notifications, invites, feedback, delivery, how long things are kept). It previously said "we do not show ads".
- Admin Students list shows 50 at a time (fast with 3,000 students).
- `supabase/check_migrations.sql` shows which database files have been run. `docs/LAUNCH_CHECKLIST.md` lists everything left to do before launch.

## Update 027
- Ads: cards have a fixed size like event cards (a long message no longer stretches the feed). Tapping opens the full ad in its own view (picture, full text, link); closing returns to the same place in the feed. Opening an ad counts as a click.
- Ad reward: only after the ad has been open for about 3 seconds, once per student per ad, checked on the server (`begin_ad_open` and `claim_ad_points`). The amount is never shown before. Closing early earns nothing.
- Ad rotation: Home, Discover, Games and Rewards each start with a different ad (the one this phone has seen least recently), so every active ad gets its turn and none disappears.
- Find a Friend: new look (hero, steps, QR pass ticket, podium) and the in-app scanner is back (scan a friend's pass: they earn the points). A person can only ever be invited once, even across events. Daily and lifetime invite limits are set when starting an event.
- Events now show up once in a while in Games and Rewards, with a clear EVENT label.
- Run `supabase/021_ad_engagement_and_invite_limits.sql`.

## Planned later (from your 16 Nov proposal)
- Ad analytics dashboard for advertisers (impressions, unique reach, unique clicks, CTR, engagement over time). Basic views, taps and the last 7 days already exist in Admin, Ads.
- Announcements separate from News, with an expiry time (24 hours by default).
- News from outside sources: first check which APIs allow it, their limits and content rules.
- Billboards: a social-style feed the admin publishes to (text, images, video, links, featured posts, kept at least 30 days).
- Places to Visit: own tag and pin icon, never expires.
- Paid ad placement levels (standard, featured, premium), always labelled as ads.
- Crumb Points history per student in the admin.
- Store: coupons, gift cards, vouchers, discount percentages, and a Digital Library.
- Cookie War: speed-based rewards and playful defeat messages (you said this is already handled).

## Update 028 (included in 029)
- **Crumb Quest fix:** the phone layout now fits one screen with nothing bleeding off the sides (word board shrinks to fit, wheel sizes from the screen height), and swiping letters works reliably on touch screens inside the app.
- **Onboarding tour:** 7 short skippable slides, shown once to first-time visitors, reopened from Profile or Support ("Take the Snacktic tour").
- **Public Rewards browsing:** visitors who are not signed in can see every reward (picture, description, type, price, offers). Getting one asks them to sign in or register.
- **Bonus Rewards (new):** special low-price items for new members. Run `supabase/022_bonus_rewards.sql`. The database enforces who can claim (account younger than the eligibility days), the end time, the quantity and the per-person limit. Admin: Rewards page, "Bonus Rewards: rules and numbers" (on/off, days, how often, where, views/clicks/claims) and a "Bonus Reward" switch on each item.
- **"Ebooks" is now "Digital"** everywhere students and admins see it.
- Service worker cache bumped to v2, so every phone drops old saved files on its next visit.

## Update 029
Run these in the Supabase SQL Editor, in order: `021` (if not yet), `022`, `023`, `024`, `025`, `026`, `027`, `028`. Then run `check_migrations.sql`: every line should say true.
- **Cookie War:** a hidden timer starts at the player's first move and stops at the end (never shown). Levels 1 to 5: the first win is a personal best worth 1 point, each clearly faster win after that pays one more (2, 3, 4 ... up to 8 paid improvements per level). The database checks the time (impossible times are ignored), keeps the best, and pays once. Losing now shows an opponent taunt on the result screen, different for each level and sharper as the levels rise (Cookie Monster at level 5), rotated so a line is not repeated back to back.
- **Points analysis (Admin, owner only):** where points come from and go (by source, for a period you choose), a list of every student with balance, earned, spent and the last 24 hours, flags for big earners, and the full transaction trail for any student. Built from the transaction records.
- **Places to Visit:** places carry a permanent green PLACES TO VISIT tag with a location pin and their own card look. The event category (for example Hangout) is no longer shown as their label.
- **News and Announcements are separate:** Discover has an Announcements tab (admin-written, new ones default to disappearing after 24 hours, with an optional start time) and a News tab (automatic feed, shown only when stories exist). See `docs/NEWS_SOURCES.md` for the API research and setup. News needs a YouTube key and the `fetch-news` function before it fills.
- **Billboards:** a new bottom tab and an admin page (post layouts: text, big picture, swipeable pictures, video, link card, quote; featured, scheduled, draft, archive, edit, delete). Every post stays up at least 30 days (the database enforces it). Featured posts can show on Home, always tagged BILLBOARD.
- **Ad analytics (Admin, Ads):** impressions, unique reach, clicks, unique clicks, click-through rate, Crumb Points paid, and activity over time per campaign, plus a copyable advertiser report with totals only.
- Onboarding now reaches everyone who has not seen it, including people who arrive through an invite link.

### Not built yet (ask for these next)
Coupons, gift cards and vouchers as reward types, percentage discounts (50/80/90/custom) with start dates and per-product limits, custom product categories; places, shops and Billboards appearing across more sections with an admin switchboard; advertiser accounts and campaign approval; premium ad placement; news from Reddit and X (see NEWS_SOURCES.md for why not); load testing for 100 to 3,000 users; a record of Find a Friend scans that did not earn a reward.

### Update 029, second round
- **Crumb Quest:** swiping now works inside the app. Cause: every letter selection rebuilt all the wheel buttons, which removed the button under the finger, so touch screens stopped sending the rest of the swipe. Buttons are now updated in place. Hint prices in the shop now show the real price the app charges (set in Admin, Points and limits). The game no longer shows "+5 crumbs" for the hidden cookie or floating "+N" popups inside Snacktic, because Crumb Points are paid by the app when the game ends, not per word.
- **Analysis (Admin, owner only):** one page with Overview (students, active right now, plays, points in and out), Games (plays, players, plays today, players in the last 15 minutes, scores, top players per game), Ads, Points (with a flag rule you set and save, for example 300 points in 4 hours), Rewards and Find a Friend. Run `supabase/028_analysis_hub.sql`.
- **News in Admin:** a News page lists fetched stories and lets you hide or delete them. Home shows one or two of the most popular. Students see a News tab in Discover once stories exist.
- **Find a Friend** uses icons instead of emoji. The reward text already follows each event's own points per friend, so it changes with the event.
- **Everything in every section:** rewards, places, Billboards and games now drop into Home, Discover, Billboards, Games and Rewards, each keeping its own label (REWARD, PLACES TO VISIT, BILLBOARD, GAME).
- Queued items are in `docs/LATER.md`.

## Update 030
Run `supabase/029_billboard_likes_comments.sql` and `supabase/030_content_trail_and_editors.sql`, then `check_migrations.sql`.
- **Billboard likes and comments.** Heart and comment buttons with counts on every post. Anyone can read; signing in is needed to like or comment (5 comments a minute at most, 500 characters). A student can delete their own comment; the owner, admins and editors can delete any.
- **Billboards on Home never run dry.** After the Home feed, Billboard posts keep coming, a page at a time, mixed up each visit, loading more as you scroll, each tagged BILLBOARD.
- **Who posted what.** Analysis has a new "Who posted" tab: one line per admin, helper or editor (posted, edited, deleted, last active) and a full list of every action with name, what and when. It is recorded by the database, so it cannot be hidden from the app. Recording starts when 030 is run. Covers Billboards, announcements, events, places, shops, ads, rewards and news.
- **Content editor role.** In Team, "Make content editor" gives someone access to Billboards and Events only. They cannot see anything else in admin, and the database enforces it.

## Update 031 (priority: getting people to sign up)
Run `supabase/031_signup_and_daily_rewards.sql` and `supabase/032_treasure_hunt.sql`, then `check_migrations.sql`. For Google sign-in, follow `docs/GOOGLE_SIGNIN.md`.
- **Sign up is impossible to miss.** First-time visitors get the tour with a bold orange Sign up bar (and Sign up with Google) on every slide. A big orange "Sign up free" banner tops Home, and a slim orange strip shows on the other screens, for anyone not signed in. Each can be dismissed.
- **Sign up with Google** on the sign-up screen, Home banner and tour. Needs setup in Supabase and Google (docs/GOOGLE_SIGNIN.md). Google users get a nickname automatically; name and WhatsApp number are asked only when they redeem a physical reward.
- **Welcome bonus:** 10 Crumb Points for signing up (you set the amount in Admin, Points and limits). Paid once, when the email is confirmed (Google straight away).
- **Daily login reward:** a 7-day cycle (a slim Claim line on Home until claimed, the full week in Profile), 5, 8, 10, 12, 15, 20, 30 (100 in total), starting again after day 7 or after a missed day. You can change each day's amount.
- **Daily Challenge retries are back to two options:** Retry with Crumb Points, or Watch an ad (free). Both count toward the daily retry limit.
- **Tour rewritten:** 9 short slides (welcome, how Crumb Points work, Discover, Games, Events you can join with Find a Friend and Treasure Hunt, Billboards, Rewards, feedback, install). Next and Skip wait 2 seconds on each slide. The last slide offers to add Snacktic to the home screen.
- **Treasure Hunt:** Admin, Treasure Hunt. Make a code, set the points and how many people can claim it, print the QR card and paste it up. When that many different people have scanned it, it says "Too late". Each person can claim a code once. A visitor who scans signs up first and is brought straight back to claim it. Shows who found each code.

## Update 032
Run `supabase/033_ads_video.sql`, `034_rewards_expansion.sql` and `035_friend_scan_log.sql`, then `check_migrations.sql`.
- **Billboard likes and comments are disconnected** (hidden from students and admins). The code and database stay; set `BILLBOARD_SOCIAL_ENABLED` to true in `src/features/billboards/flags.ts` to bring them back.
- **Videos in ads.** An ad can have a video link: a YouTube link (opens in YouTube) or a direct .mp4 link (plays inside the ad). Add it in Admin, Ads.
- **Bigger Rewards Store.** Digital products can be an e-book, novel, coupon, gift card, discount voucher, subscription, template, download or other. Percentage discounts (50, 80, 90 or any percent) with optional start and end dates. A limit on how many times one person can get a reward. Categories you create (Admin, Rewards, Store categories) with filter chips in the store. All prices are worked out in the database, so they cannot be tricked.
- **Find a Friend scan record.** Every scan is recorded with its outcome (rewarded, already invited, own code, limit reached, bad code, no event), shown in Analysis, Find a Friend.
- **Where content appears (Admin, owner only).** Tick which kinds of content (rewards, places, Billboard posts, games) may drop into Home, Discover, Billboards, Games and Rewards. No database update needed.
- **News on Home is occasional.** About half of visits show one or two stories picked at random from the news pool (not always the most popular), and nowhere else outside the News section.
- **Load test kit:** `loadtest/snacktic-k6.js` and `docs/LOAD_TEST.md` (100 to 2,000 students). Run it against a copy of the project, not the live one.

## Update 033
Run `supabase/036_event_points.sql`, then `check_migrations.sql`.
- **News is no longer on Home.** It lives only in its own News tab in Discover (shown once stories exist), plus its page in Admin.
- **Crumb Points for looking at an event.** In Admin, Events, each event has "Crumb Points for looking at this event" (0 means none, up to 50). A signed-in student who opens the event and keeps it open for the set time earns those points once. The time is set in Admin, Points and limits (starts at 3 seconds). The amount is not shown in advance; after earning, a small "+N Crumb Points" note appears. The server runs the clock and there is a limit of 20 event rewards a day per student.

## Update 034
Run `supabase/037_game_art.sql`, then `check_migrations.sql`.
- **Interactive guided tour** replaces the slide tour. A guide (a smiling cookie that pops out and waves) takes the person through the real app: it moves to a screen, dims everything except one part, and explains it in typed-out text. On some steps the person taps the lit-up button themselves (Games, Rewards, Discover). A bold orange "Sign up free" button stays on screen the whole time and is always optional. Next and Skip still wait two seconds on each step. The last step offers Sign up, Sign up with Google, or Maybe later. Reopen it from Profile or Support. The lit-up parts come from `data-tour` marks in the app (nav, game grid, reward grid, Discover tabs).
- **Game pictures.** Admin, Game pictures: upload one picture per game. Every game card on the Games page now has the same picture shape (empty slots too), so the grid is even.
- **Crunchy sound.** Every tap on a button, tab or link makes a short cookie-bite sound. The sound switch in Profile turns it off. Add `data-silent` to anything that should stay quiet.
- **Game developer guide:** `docs/ADDING_A_GAME.md` (also as a Word file) says what a game must be, how it reports a result, what to hand over, and what Snacktic does for the game (points, accounts, Daily Challenge limits, anti-cheat).

## Update 035 (fixes after testing the tour on a phone)
Run `supabase/038_tour_points.sql`, then `check_migrations.sql`.
- **The click sound is gone.** Every tap no longer makes a sound. (The soft tap on some cards and the coin sound for points stay, and the Profile switch still turns sounds off.) If you want a click sound later, send a short sound file and it can be added, off by default.
- **The giant cookie on the Games page is fixed.** The picture box on game cards was not positioned, so the card art spread over the whole page.
- **The tour's tap steps work.** The tour layer was covering the lit-up button and eating your tap. Now only the dimmed area catches taps, and tapping there makes the guide react ("Not there!") instead of doing nothing. On "tap it yourself" steps there is no Next button; after a few seconds "Can't find it? Take me there" appears.
- **The guide no longer covers what it explains.** It sits at the other end of the screen, a tall list is only lit up as far as fits above it, and on a wide screen it sits in a corner. Ads are hidden from the lists while the tour runs, so the Rewards step shows real rewards.
- **The guide is the real Snacktic cookie** (not a drawn one) with a pair of eyes that look at what it points at, or where you last touched. It floats, hops on each new step, shakes its head on a wrong tap and cheers when you earn points.
- **Points for the tour.** Each part you finish earns 1 Crumb Point (you can change it in Admin, Points and limits), once per account. Visitors' points are saved on their phone and collected as soon as they sign up. A small note shows each point as it is earned.
- **Install help in the tour:** a real "Install Snacktic" button when the browser allows it, otherwise steps for the phone with an arrow pointing at the Share button (iPhone) or the browser menu (Android).
- **Ads: a WhatsApp number field.** In Admin, Ads, type the number (for example 0803 123 4567). The ad's button opens WhatsApp with a message ready. No link to build by hand.

## Update 045 (Friend Points store experience)
No SQL. The store is now an experience, not just a grid.
- **Hero:** a large header with the sponsor's name (and the sponsor's top picture if one is set), the student's FP, the time left and an "Ending soon" chip in the last 24 hours. Floating crumbs and a slow colour sweep. The extra "FP expire" sentence is gone (the countdown says it).
- **Just landed:** a swipe-sideways row of NEW products above everything else.
- **Everything in the store:** the endless shuffled loop; cards pop in one after another.
- **Banners everywhere:** wide banners every 6 products, square tiles every 7, and a footer. If Snacktic sponsors and no picture was added for a spot, built-in Snacktic banners fill it (cookie mark and a tagline), so the spot is never empty. A sponsor's own pictures always replace them.
- **Ads:** while Snacktic sponsors, the regular Snacktic ads (the same ones as the rest of the app, with the same points for viewing) appear every 9 products. With an outside sponsor, none of Snacktic's ads, banners or wording appear.
- **Fix:** the page could grow wider than the screen when the NEW row was long.

## Update 044 (tour fixes, no cookie eyes, shorter Profile)
No SQL. 
- **Tour points:** the database already pays each tour part once per account, ever (tested again: second claim pays 0). The repeat "+1 Crumb Point saved" note could still reappear after signing in and out, because the phone's list of finished parts was wiped after collecting. It is now kept, so repeating the tour shows nothing and pays nothing.
- **Tour guide:** the cookie no longer has eyes.
- **Tour on first visit:** it also waits on the invite landing page (`/i/...`), like the other link pages, and opens once the person goes Home.
- **Profile:** Email preferences, Sound effects and Phone notifications are now under one "Settings" row that expands.

## Update 043 (visual refresh, round 1)
No SQL in this update. Looks only (CSS), nothing about how anything works changes.
- **Calmer and more professional:** smaller text scale (body 16px), tighter corners, flat cards with a thin line instead of heavy shadows, no tilted stickers, no decorative bubbles. Page titles are plain with a small coloured bar. Orange now means points and the main action; the chosen tab or chip is dark chocolate.
- **Buttons:** secondary buttons are soft cream fills instead of heavy black outlines (Change password, Support, Filter and so on).
- **Fixes:** Discover's four tabs no longer wrap out of their pill (one row, scrolls sideways if needed). The "Find Your Friend is live" tag is one slim line with a Play button, not a large banner.
- **Rewards:** the points card is smaller and flat; reward cards are flatter.
- **Admin:** its own denser, cooler look (smaller type, grey-cream background, compact fields). The "Go to" menu is plain grouped rows instead of big outlined buttons.
- **Next rounds (need your design research):** profile as grouped settings rows, a lighter top bar, bottom bar style, Home layout, motion. See LATER.md.

## Update 042 (regular invite link)
Run `supabase/045_invite_link.sql`, then `check_migrations.sql`. **Data change:** adds one empty column to profiles (`invite_code`, filled the first time a student opens their invite card), new tables, and allows one more kind of points history ("referral"). No existing row is changed or deleted.
- **Profile, Invite friends:** a Share my link button and a "N joined" count. The link opens a short welcome page; the person signs up, and the inviter is credited once.
- **Rules:** a brand-new account only (created within the last 2 days, setting); one inviter per person (first wins); no self-invites; no Friend Points, regular points only: 1 by default (owner can set 1 to 3) for up to 500 joiners per inviter (setting). The per-network slow-down applies. Credits can be reversed like any points (Security, reverse a transaction).
- **Admin, Invite link (owner only):** on/off, points, limit, newness window, totals, top inviters.

## Update 041 (Page X, stage 4)
Run `supabase/044_page_x.sql`, then `check_migrations.sql`. **Data change:** adds a `page_x` column to rewards (false for every existing reward) and new Page X tables. Nothing existing is changed or deleted.
- **The meter:** invisible, one per student. Filled by: opening Snacktic on a new day, opening an event, playing a game, looking at a reward, buying a reward, and time on Snacktic (a beat every 5 minutes while the app is on screen). Each kind has points and a daily maximum (Admin, Page X, Rules), so one activity cannot fill it alone. The database decides; the app only reports. Default target 300.
- **The icon:** a small floating "X" when the meter is full. It lives only in memory, so it is gone on refresh or leaving the app. If missed it can return after 36 hours (setting). Asking for it counts as being shown. Suspended accounts and new members (still in the Bonus Rewards period) never see it and do not fill a meter.
- **The market:** regular rewards ticked "Available for Page X" (Rewards and orders, on each reward's form), at half the regular price rounded down, minimum 1 (451 becomes 225). Bonus Rewards cannot be in it. No stacking with any other discount. Physical items need the WhatsApp number and a delivery place, same as the regular store. One purchase per full meter; a purchase resets the meter to 0. Same stock and per-person limit rules. Safe against two taps at once (tested).
- **Admin, Page X (owner only):** on/off, target, return time, the per-activity rules, numbers (icon shown, market opened, bought, points spent, top rewards), "Show the icon to me" (your screen only, nothing changes, nothing can be bought), and find an account by nickname to see or set its meter (logged in Security).
- **Not in this update:** the regular referral link; a phone notification for Page X.

## Update 040 (announcement button, shorter Find Your Friend text)
Run `supabase/043_fp_store_push.sql`, then `check_migrations.sql`. **Data change:** products that were hidden become visible (nothing is deleted); products already released are marked as announced. The old Release function is removed.
- **FP store products:** visible to students the moment they are saved. Admin, Friend Points store shows "not announced yet" on new ones and one **Send announcement (N)** button. It sends ONE notification to everyone covering everything new. Owner only; refused when no challenge is live or nothing is new. Hiding a product (Available off) keeps it out of both the store and the announcement.
- **Find Your Friend page:** only the basics ("Find a friend: scan them or let them scan you"), with a short expandable "More details". Rules students can discover themselves are no longer spelled out. Scan messages and the landing page are shorter.
- **Later:** a full overhaul of the interface (owner's request, not started). Principle: don't show students information they don't need.

## Update 039 (Friend Points store, stage 3)
Run `supabase/042_fp_store.sql`, then `check_migrations.sql`.
- **Where:** Rewards shows an "Open the Friend Points store" button while a Find Your Friend challenge is live. The store is full screen (the rest of the app is hidden), has its own opening animation (tap to skip), an endless loop of products in a different order each pass, no categories, tap a product to expand it, NEW and SOLD OUT labels, and "Only N left" when 5 or fewer remain. It is closed when no challenge is live, or when you close it.
- **Products (Admin, Friend Points store, Products):** you set the name, description, picture, price in FP and stock (empty = unlimited). Superseded by Update 040: products now show as soon as they are saved, and one **Send announcement** button tells everyone. Price or stock changes are logged in Security.
- **Buying:** costs FP only (never Crumb Points). Needs a WhatsApp number and a delivery place, like regular rewards. Safe against two people taking the last one (tested with five at once). **Decision I made:** a student can buy each product once by default so one person cannot empty a shelf; change it under Look and sponsor.
- **Orders (Admin, Orders):** admins mark delivered; only the owner can cancel. Cancelling during the challenge gives the FP back and restocks; after the challenge ends the FP have already expired, so nothing is refunded (the product is still restocked).
- **Look and sponsor:** sponsor name ("Sponsored by"), two colours, NEW tag length, purchases per product. Slots (pictures with an optional https link and caption): entrance, top banner, wide banners (up to 6) between rows, boxed slots (up to 6) among the products, footer strip. **Snacktic is the default sponsor:** empty top and footer slots show Snacktic's own branding. **Outside sponsor:** only its slots appear and nothing from Snacktic.
- **Pictures only for now.** A video field is reserved on products and slots but is not used or shown yet.
- **Notification:** the announcement is an in-app notification. A phone push is not sent by this update.
- **Not in this update:** "My place isn't listed" inside the store (use the regular Rewards page), and the regular referral link.

## Update 038 (Find Your Friend with Friend Points, stage 2)
Run `supabase/041_friend_points.sql`, then `check_migrations.sql`.
- **Who earns:** the person whose QR pass is scanned earns Friend Points (FP). The scanner earns nothing from the scan. A camera scan alone never pays; a brand-new person finishes sign-up first, and still gets the normal sign-up bonus.
- **The QR code changes every 30 minutes** (owner can change it). A scan works for the current and the previous code. A new person who scans with a phone camera is given a 3-hour ticket, so a slow sign-up does not lose the scan. The share-link button is gone from this page.
- **Each scan pays 1, 2 or 3 FP**, picked by the database and never shown. About 68/30/2 for an average student, about 55/37/8 for a very active one (active = days in the last 14 on which they earned points). A 2 or more is guaranteed by the 4th award and at least once in every 10. A 3 needs the scanner on a different network from that pass's earlier scanners. Refreshing or invalid scans never affect the odds.
- **Limits (Admin, Find Your Friend, Rules):** 300 people one person can scan per challenge; 20 different people can scan one pass (lifetime, or fresh each challenge); if A scans B, B can never scan A back and A can never scan B again (one scan per pair, ever, across all challenges); no self-scans; an account earning more than 900 FP is flagged in the Security log.
- **FP expire the moment the challenge ends.** The balance only counts the live challenge. An FP badge with the end time shows on Find Your Friend and on Rewards, plus an "Ending soon" notice for the last 24 hours (editable).
- **Leaderboard** is ranked by FP. **Top 3 prizes** are paid in regular points, automatically every 10 minutes after the challenge ends (needs pg_cron, which the free plan has). If a top 3 account is flagged, nothing is paid automatically; the Security log says so and you pay with the button after checking. Auto-pay can be switched off.
- **Reversals:** Admin, Find Your Friend, Scans and flags: take back one scan's FP with a reason. Recorded with your name. FP may go below zero.
- **Old pass links stop working** (they were permanent). The old "points per find" and daily/lifetime invite limits are replaced by the rules above; past results are kept.
- **Not in this update:** spending FP (the FP Rewards Store is the next stage) and the separate regular referral link (1 point for the referrer, capped at 500 joiners).

## Update 037 (security foundation, stage 1 of the rewards plan)
Run `supabase/040_security_foundation.sql`, then `check_migrations.sql`. Nothing changes for students except the safeguards below.
- **Bug fixed: gift limit could be beaten.** If several students gifted the same person at the same instant, each passed the daily receiving limit and together they went over it. Proven on a test database, fixed by locking the receiver (and sender) first. The same lock now protects the Find a Friend daily and lifetime invite caps. Re-tested: six simultaneous gifts now stop at the limit.
- **Security log.** Flags, lifts, reversals, manual point changes and setting changes are written to a log nobody can edit. Kept 180 days.
- **Network slow-down (never a ban).** Gifts, invites, treasure codes and bug reports are counted per network. A network that does more than the limit (default 300 in 10 minutes) is flagged for 2 days and may do one action every 20 seconds. Campus Wi-Fi: add it under "Trusted networks" and it is never slowed. The owner can lift any flag with one tap. IPv6 addresses are grouped by their first 64 bits.
- **Reversals.** Owner only. The original transaction stays; a "reversal" line takes the points back, with the reason, the owner's name and a notification to the student. A transaction can be reversed once. Purchases cannot (cancel the order). Balances may go below zero, which blocks spending and gifting until positive again.
- **The points history can no longer be edited**, only added to.
- **Manual point changes** by the owner now need a reason (3+ letters) and are logged.
- **Bug-report screenshots** must now have the exact file name the app creates.
- **Admin, Security** (owner only): flagged networks with Lift, limits, trusted networks with "Check my network", find a student's transactions and reverse, and the log.
- **Backups:** see `docs/BACKUPS.md` (Supabase Pro daily backups).

**Check once on the live site:** open Admin, Security, tap "Check my network" on campus Wi-Fi and on mobile data. It should show an address and `cf-connecting-ip`. If it says "not found", tell me: address reading depends on headers the real Supabase gateway sends, which cannot be tested outside it.

**Known limits.** A refused action that raises an error cannot be logged individually (the database rolls the log back with it); flags are counted from actions that succeed. Anyone can still upload a bug-report picture without signing in (small, picture-only, file name enforced); watch storage on the Admin storage page.

## Update 049 (fixes from 047)
No SQL.
- **Admin menu:** the dropdown is back, now grouped under Content, Store, People, Games, Promote and Control. The circle menu and the round button are removed.
- **Spring:** bottom only. The top is left to the browser, so pull-to-refresh works again (the earlier version blocked it). The spring now starts when the page reaches its end, even mid-swipe.
- **Page change shake:** sliding in from the right made the page momentarily wider than the screen. Horizontal overflow is now clipped and the slide is shorter.
- **Rewards "Just added":** it showed the 6 cheapest items, not the newest. It now shows the 6 newest, and the rest follow in price order. Smaller square pictures in that row.
- **Guest profile:** a "Take a quick tour and earn points" button above the sign-up form.

## Update 055 (undo the big event pictures, fixes from owner testing)
No SQL.
- **Event and place cards are back to 16:10** (they went to 4:3 in 046 by mistake: the bigger-picture feedback was about the Rewards section only; ads and events must look alike). The big 4:5 first card on Home is removed too.
- **Home order:** slim bars, weather, first two cards, sign-up card (visitors), the rest.
- **Skipping the tour no longer pays a point** (only reaching the last step pays "join"). Before, "Skip the tour" counted as finishing.
- **Find Your Friend tag:** now a chocolate banner with the name, time left and an orange Play button; a light glides across it instead of pumping.
- **Pop-ups and detail sheets stop at about 84-86% of the screen height** and scroll inside (before, the detail sheet filled 96%).
- **Billboards:** single pictures and gallery pictures are 4:5 (taller); videos stay 16:9. To undo: change the aspect-ratio lines in features/billboards/billboards.css.

## Update 054 (sign-in, Home, feel pass 2)
No SQL.
- **Home opens on pictures:** the first two feed cards come straight after the slim bars (the first is a tall 4:5 picture). Then the sign-up card, weather, and "More for you". The "Home" title text is hidden (kept for screen readers). Weather card wraps instead of squeezing its text.
- **Sign-up screen:** shorter pitch, a swipeable row of real reward pictures (from the rewards that have pictures), the tour link, Privacy and Fair play links always visible.
- **Hold to confirm:** new `HoldButton` (press and hold 0.7s, fills, buzz; Enter/Space works for keyboard). Used for reward purchases of 500 points or more (`BIG_SPEND` in RewardsDashboard) and for Page X purchases.
- **Switches:** every checkbox made with `CheckboxField` is now a switch with a bouncy knob.
- **Goal bars:** a thin orange bar on a reward card and in its details shows how close the student is (only when they cannot afford it yet). The grey button already says "Need N more".
- **Sound is OFF by default** on new devices (the owner finds the sound unpleasant). Existing devices that chose On keep it; devices that never chose now start Off.

## Update 053 (ended challenge, notifications)
No SQL.
- **Find a Friend tag, FP store button and Games card stayed after the challenge ended** (for the owner account, which can read every challenge). The "live" check now also requires switched on + started + not ended, and re-checks the moment the end time passes.
- **Notifications:** if the phone's background helper is missing for a moment (right after a reset), it is registered again before subscribing; a browser-blocked permission now gives a clear message; a failed subscribe gives a readable message.
- **Sounds:** the sound switch is stored in the browser, so clearing site data resets it to ON. Profile > Settings > Sound turns it off. (Open question for the owner: should new devices start with sound off?)

## Update 052 (self-heal for missing styles)
No SQL. After redeploying 050 the owner saw the app with no styles at all (plain text and huge pictures). The stylesheet itself builds fine; the likely cause is the phone's old saved copy (see 051). index.html now also checks, 2.5 seconds after load, that the styles arrived; if not, it clears the saved files and reloads once.

## Update 051 (white-screen protection)
No SQL. After 050 the owner saw a completely white app. The code ran without errors in a browser test (signed in and out, admin menu included), so the likely cause was the phone's saved files. Changes:
- **Error screen:** a crash on any screen now shows "Something went wrong" with a Reload button, never a blank page. Reload also forgets the saved files first.
- **If the app draws nothing for 8 seconds** (a file failed to load), index.html shows "Snacktic did not open" with a Try again button that clears saved files.
- **Service worker (v3):** a missing script or style file that comes back as the app's HTML page is no longer saved in place of the file (that could keep the app white until the cache was cleared). Moving to v3 also discards every phone's old saved files once.

## Update 050 (folding admin menu)
No SQL. The admin dropdown now shows six folded rows (Content, Store, People, Games, Promote, Control) with a count each. Tapping one opens it and closes the others; a dot shows which group holds the page you are on. The circle menu may come back later, built for small phones.

## Update 048 (small details that feel good)
No SQL. From design tips the owner collected.
- **Busy button:** `Button` has a `busy` prop (spinner, ignores taps). Used on buying a reward and buying in the FP store.
- **Confetti and a buzz** after a successful purchase (reward store and FP store). Respects reduced motion.
- **Heart pops** with a short buzz when you like a post.
- **Copy feedback:** the invite button turns green and says "Link copied" for 2 seconds.
- **Checked and fine:** no "view all" buttons or dead ends in the student app; the only "Coming soon" is the Games card.
- **Ideas kept for later:** switch-style toggles with a bounce, hold-to-confirm for big spends, a button that explains why it is grey, progress bars toward goals (Zeigarnik), a plus button with quick actions, Apple sign-in and a privacy link on the sign-in screen, Home leading with today's action.

## Update 047 (motion and the admin circle menu)
No SQL.
- **Admin menu:** a round floating button opens a circle of 6 groups (Content, Store, People, Games, Promote, Control); tapping one opens a ring of its pages. Bubbles spring out from the centre. Admins who are not the owner see fewer pages; a content editor goes straight to their ring. Each admin page has a one-line "what this is for" hint under its name.
- **Rewards and orders (admin):** now three tabs: Orders, Items, Offers and categories.
- **Page changes:** the new page expands in from the side of the tab you tapped (along the bottom bar), or up from below for deeper pages. Tabs inside a page (Discover, Rewards) fade up. The tapped nav icon pops, buttons press in, lists arrive one after another.
- **Spring at the ends:** pulling past the top or bottom of a page moves the content a little and springs back (touch only; not for lists, sheets or sideways rows). Turned off for people who prefer less motion.
- **Not done:** the old page does not shrink out before the new one expands (it leaves at once). Needs a different approach later.

## Update 046 (bigger pictures, less text)
No SQL. From a tester's feedback.
- **Reward cards:** a tall picture, the name and the price; nothing else. The description and the "More details" link are gone. The whole card opens the details (the details sheet holds the full text and the Get button). Owned items still show "Open".
- **Rewards grid:** two to a row on a phone, tighter gaps. **Feed cards:** picture is 4:3 (was 16:10).
- **Sideways rows show an edge:** the "Just added" rail cards are 62% of the screen wide so the next one always peeks; the Discover tabs fade out on the right.
- **Tour on a new account:** the "seen" flag is per browser, so a brand-new account on a browser that already showed the tour skipped it. Now it is also stored per account, and an account made in the last 15 minutes gets the tour unless the browser showed it in the last 30 minutes (someone who just finished it as a guest and signed up).
- **Not done yet:** simpler admin controls (waiting for the owner's list of what feels overwhelming).

## Update 036 (small items before the big rewards update)
Run `supabase/039_reward_views.sql`, then `check_migrations.sql`. The plan for what comes next is `docs/REWARDS_PLAN.md`.
- **Tap a reward to expand it.** In the Rewards store, tapping a reward's picture or "More details" opens everything (the full description, price, how many are left) with the same button as the card. Long descriptions are no longer cramped.
- **The app records opens.** When a signed-in student opens a reward's details, the app records the open and how many seconds it stayed in front of them. The owner sees it in Admin, Analysis, Rewards ("What students open and how long they look"). Seconds cannot be inflated: the database caps them at the real time. Records older than 60 days are removed by the nightly cleanup. It never gives or takes points.
- **Fair play page** (`/#/fair-play`), linked from sign-up, Profile and Find a Friend. Edit the wording in `src/pages/profile/FairPlayPage.tsx`.
- **Find a Friend is called a challenge** (not an event) in the app and admin, and in the tour. Database names are unchanged.
- **Sound file replaced** with the owner's corrected `src/services/sound.ts` (it includes `playCrunch`, which the earlier copy lacked).
- `check_migrations.sql` fix: the "024 points analysis" line said false even when every file had been run (a later file changed that function's shape). It now checks the function by name.
- Docs refreshed (README, this file, `docs/REWARDS_PLAN.md`).

## Update 056 — Weather now, livelier tag, uniform pictures
- Weather describes current conditions (feels-like temperature, cloud, rain, day/night) instead of the whole-day forecast; refreshes every 15 minutes and when the app is reopened.
- Find a Friend tag: star badge with ring pulse and wiggle, "Play" pill wobble, keeps the sheen.
- FP store product pictures are 4:5, matching rewards and billboards.
- No SQL. Latest SQL remains `supabase/045_invite_link.sql`.

## Update 057 — FP store alive, tidier admin, general weather
- FP store: soft blurred sponsor picture and drifting dots behind the cards, balance counts up, hero picture slowly zooms, cards reveal as they scroll in (supporting browsers), NEW tag glints, and a thin bar on each product shows how close the student is to affording it.
- Events admin: Live and upcoming / Ended tabs, compact rows, form reordered (picture, times, category first) with optional details folded.
- Students admin: Everyone / Suspended / Team filters, one-line rows that open to show details and actions.
- First-time admin welcome (once per account on a device).
- Weather on Home shows general weather for the chosen place or the campus. The phone is asked for its location only when the student taps "Use my location".
- No SQL. Latest SQL remains `supabase/045_invite_link.sql`.

## Update 058 — Events need a description and a place
- Description and Where are now required when saving an event; only points and contact stay optional and folded.
- No SQL.

## Update 059 — News feed that learns, events recycled
- New News page (`/news`): For you / Latest / Near you, topic chips, like, share, and YouTube stories play in the card. Articles open at their source (copying articles and embedding news sites are not allowed).
- Every story gets a topic by keywords. Liking raises that topic's number on the student's own device (two-week fade, like the event interests); every third story is a topic they rarely read.
- Home: after the 5th card a story slides in, then one after every 6 more (up to 6), never right after an ad, with a "More news and updates" card after the first.
- Home: when the feed has fewer than 10 cards, the soonest events come round once more (never endlessly).
- Setup steps for the fetcher: `docs/NEWS_SETUP.md`. No new SQL (025 was already written).

## Update 060 — Handover documents (no app change)
- `docs/NEWS_SETUP_MESSAGE.md`: a message to hand to whoever turns the news on.
- `docs/GAME_BRIEF.md` and `docs/game-starter/game-starter.html`: a short brief and a tested starter file for building a new game that drops in easily (reports one result per round).

## Update 061 — News card matches the app, more news, better topics
- News card now has the same heart and share icons, on the right, as event and place cards. The "Read at the source" link is gone: tapping anywhere on the card (or the headline) opens the story at its source; the play button plays a video in place.
- Topic tagging replaced by the owner's corrected version: whole-word matches only, headline words count double, so videos land in the right topic.
- Home: a story after the 4th card and one after every 4 more (up to 20 ranked stories), the list can come round once more, and a few close the feed.
- No SQL.

## Update 062 — Fix for broken styles (from 061), News update block, livelier Find a Friend tag
- FIX: Update 061 left an unclosed `@media` rule in `src/features/news/news.css`. Browsers dropped styles after it, which shifted layouts and removed borders across pages. Repaired.
- The build now runs `scripts/check-css.mjs` first and stops if any stylesheet has unbalanced braces.
- Home: news now appears as a small, flat "News update" block (two stories, "See all news"), after the 5th card and then every 8 cards, quiet next to the bold event cards. News page cards are labelled "News update" instead of a category.
- Find a Friend tag: orange to pink gradient, lemon-green star badge, dark Play button.
- No SQL.

## Update 063 — More news, popular stories, featured rewards, days left
- SQL: `supabase/046_news_likes.sql` (run once, then `check_migrations.sql` should show "046 News likes" as true). **Latest SQL is now 046.** Also needs `025_news_and_announcements.sql` and the news fetcher (`docs/NEWS_SETUP.md`) for any stories to exist. Students' news likes are counted on the server (one like per student per story). Until it is run everything still works, with no popularity.
- Home: "News update" blocks come more often (after the 3rd card, then every 5), and every second block is followed by a full card for a movie trailer or a story with 3 or more likes. Lists come round once more and one block closes the feed.
- Featured rewards: a swipeable row (Offer, New, Limited tags) with "See all" to the store, once in the feed after the 7th card.
- News page: an event slides in (labelled EVENT) after every 4 stories. Billboards page: a News update block after every 4 posts.
- Events show days left ("Happening now · 3 days left", "in 3 days"). The bottom menu bar has rounded top corners.

## Update 064 — Page X feels special, fixes
- Page X icon: a soft pink-orange orb that drifts slowly around the screen, can be dragged anywhere (the spot is remembered; it stays put for a minute after a drag), and opens on a tap only. Starts on the left, clear of the right thumb.
- Page X page: a hero header ("A page you will not find anywhere else. Half price, just for you. Close it and it is gone."), a small celebration on opening. Closing it, or leaving the app while it is open, makes it vanish until the meter fills again.
- Admin, Page X: a list of every reward with a tick box to choose what is sold in Page X. New-member offers cannot be in Page X (the database excludes them), which is why they never showed.
- Home "Featured rewards" no longer shows new-member offers to people who cannot get them.
- Number boxes everywhere select their contents when tapped, so typing replaces the 0.
- Find a Friend tag: Play button is white with dark text (no brown).
- Decisions: no anonymous posting (not for this platform). Digital item handling and the billboard text look are on the list for later.
- No SQL.

## Update 065 — Page X opens, pink Find a Friend tag, colour pass v1, reports
- FIX: the Page X icon opened and closed straight away on a real phone (the same touch hit the dialog's backdrop). It now opens on the click after the finger lifts.
- Find a Friend tag: pink background, orange Play button, cream star badge (brand colours only, no white).
- Admin, Page X items: grouped by reward category in folded sections, with a search box.
- Colour pass v1: section banners — Rewards orange, Billboards lemon green, Games pink, Discover and News pink; progress bars (reward goal, FP store) are lemon green.
- Admin analysis: ads shown as small stat tiles; "Download all campaigns", per-campaign "Download days" and the points report download as spreadsheet files (CSV).
- No SQL. To check the database is up to date, run `supabase/check_migrations.sql`: every row should be true (046 News likes included).

## Update 066 (colour pass round 2)
- No white: card surfaces are warm paper (`--bg-surface`), white text became cream or brown, white badges became cream. Only QR codes stay white so phones can scan them.
- Page headers are now tinted panels (orange, pink, lemon green) with a thick colour edge. The bottom bar tab lights up in the page colour (Discover and Games pink, Billboards lemon green, others orange).
- Find a Friend tag: deeper rose, brown badge with orange star, orange Play with a brown outline.

## Update 067 (Page X experience, Find a Friend star, Home order)
- Page X is now a full-screen experience: an opening ("You found Page X. Not everyone does."), a hero filling about half the screen that thanks the student for being loyal, half-price cards that appear one by one, and one pick only (the pick lights up, the rest dim, a bottom dock confirms it). Leaving asks "Leave Page X?" first. The database rule of one purchase per full meter is unchanged.
- Find a Friend tag: lemon green star on a deep rose badge.
- Home: the Featured rewards rail now comes after the 5th event card, so events always come first.

## Update 068 (order alerts)
- SQL: `supabase/047_order_alerts.sql` (run once; `check_migrations.sql` should show "047 Order alerts" as true). **Latest SQL is now 047.**
- When a student orders, every owner and admin (not editors) gets a notification: in the app bell, and on their phone through the existing "push-messages" webhook. Physical orders (Rewards store, Page X, Friend Points store) each send their own alert. Digital purchases group: within 30 minutes they raise the count on one alert instead of sending more.
- Roles are set in Admin, Team (owner only): admin, editor or student, by email.

## Update 069 (Fuse, slot 4)
- New game **Fuse** in slot 4 (`public/games/fuse.html`, wrapper `src/games/fuse/index.tsx`, notes `src/games/fuse/SCORING.md`). Modes: Classic and Daily Challenge.
- The game can ask the app for extras (+3 moves, Bomb, heart) with a `request-reward` message. The app answers with `reward-result` after an ad (15 seconds, `src/games/shared/RewardAdGate.tsx`) or after taking Crumb Points (`spend_game_item`). The game also receives a `hello` message saying which extras are on offer and their prices. Points are only offered to signed-in students, ads only while a live ad exists. Fuse never touches points itself.
- SQL: `supabase/048_fuse_game.sql` (run once; `check_migrations.sql` should show "048 Fuse game" as true). **Latest SQL is now 048.** It adds the points rules, milestones and extra prices. All numbers can be changed in Admin.
- Point system: Daily Challenge pays 0.003 points per score point from a target score of 3,000 (3,000 pays 9, 10,000 pays 30), at most 60 a day. Classic pays once-ever milestones: 3,000 pays 5, 8,000 pays 10, 20,000 pays 20, 50,000 pays 30.
- Still needed from the owner: a cover picture for Fuse (Admin, Game pictures).

## Update 070 (Fuse version 11)
- `public/games/fuse.html` replaced by the owner's version 11 (levels, boards, layout). The messages to the app are unchanged. A perfect-play test scored about 16,000 on the daily boards, so the points rules from 048 still fit. No SQL.
- Open design item: the game entry screen. Today a plain "Play / Play (free today)" chooser sits in front of every game, and the game's own menu comes after it. Proposal (mock sent to the owner): one game page with the cover, Classic and Daily side by side, levels, daily status, and retries.

## Update 071 (game page, Fuse fixes, points safety notes)
- New game page for Crumbly, Crumb Quest and Fuse (`ModeChooser`): the game's cover picture (if one is uploaded), then Classic and Daily Challenge side by side with a status line for the daily try. Cookie Wall Race has its own flow and is unchanged.
- Fuse, Classic: leaving a run now pays what the run reached. The game sends a `progress` message after each cleared level and the app submits it when the student leaves. Before, only a finished run was sent, so leaving lost the score.
- Fuse sound now follows the Profile sound switch. Both game changes are marked `SNACKTIC-PATCH` inside `public/games/fuse.html` and listed in `docs/GAME_BRIEF.md`; a new version of the game from the owner must keep them.
- `docs/POINTS_SOURCES.md`: every source of points, what the server checks, and the honest gap (the score a game reports can be changed on the phone).

## Update 072 (Fuse Classic score stacks up)
- Fuse Classic now keeps a running total (`save.total`, synced with the rest of the game's save). Each cleared level adds to it, the HUD and menu show it, and it is what the app reports and the milestones (3,000 / 8,000 / 20,000 / 50,000) are measured on. It no longer resets when you leave and come back. Replays and the Daily Challenge do not add to it. A level you fail keeps what you scored in it.
- SQL: `supabase/049_fuse_total.sql` (run once; `check_migrations.sql` should show "049 Fuse total" as true). **Latest SQL is now 049.** It raises the Classic score ceiling to 2,000,000 because the number is now a lifetime total.
- Marked `SNACKTIC-PATCH 3` in `public/games/fuse.html`; keep it if the game file is replaced.

## Update 073 (Fuse v21, Player analysis)
- `public/games/fuse.html` is now the owner's version 21 (about 3.5 MB because the music is inside the file). It already has the rule that refreshing in the middle of a level costs a heart (the level is remembered as "live" and counted as a failed board on the next load; tested: 5 hearts to 4). Our three patches (`SNACKTIC-PATCH 1` sound switch, `2` progress message, `3` Classic running total) were re-applied. Keep them if the file is replaced again.
- The `progress` message now also carries `level`, `help` (`none`, `booster`, `ad`, `both`) and `fails` (boards failed before clearing). The wrapper stores it with `log_level_pass`.
- SQL: `supabase/050_level_log.sql` (run once; `check_migrations.sql` should show "050 Level log" as true). **Latest SQL is now 050.** Table `game_level_log` holds the first clear of each level per student. Students cannot read or write it directly.
- Admin -> Analysis -> Games now has two compartments: **Plays** (as before) and **Player analysis**. Player analysis has **Players** (search, who is on which level, "Details" shows the levels that needed help and the full list) and **Level difficulty** (hardest levels first: share needing help, ads, boosters, average failed boards). Choose the game at the top.
- Phone fix: the seven Analysis tabs scroll sideways inside their own row, so the page no longer widens.
- Levels cleared before update 073 are not in the log. Only Fuse reports levels so far; the game picker lists the others for later.
- Planned, not built: game gallery after game 4 (completing a whole game pays a one-time bonus by difficulty), vendor accounts.

## Update 074 (Games page, tour, Fuse points)
- Games page: the four games are always a 2 x 2 grid. The ad no longer sits inside the grid (it used to be woven in after the third game, which pushed Fuse alone onto the next row); it now sits below the games. Cards stay inside their own column on narrow phones.
- Tour: the Discover step now names News, and a new "Campus News" step follows it (one more step than before; see `tourSteps.ts`).
- SQL: `supabase/051_fuse_points_and_tour.sql` (run once; `check_migrations.sql` should show "051 Fuse points and tour" as true). **Latest SQL is now 051.** Fuse Daily now pays 0.0015 points per score point, at most 30 a round and a day (was 0.003, 60, 60). Classic bonuses are 3 / 6 / 12 / 20 (was 5 / 10 / 20 / 30), paid once ever. It only changes numbers that are still at the 048 values, so Admin edits are kept. It also lets the new tour part "news" pay its tour points.
- Planned, not built: game gallery (completing a whole game pays a one-time bonus by difficulty, each level confirmed by the server one at a time, with timing checks and flags) and vendor accounts. The level log from update 073 (`game_level_log`, with `passed_at`) is the base for the per-level confirmation.

## Update 075 (game progress no longer crosses accounts)
- Bug: games keep their progress in the phone's storage, and the app copied it to the database. The phone copy was never tied to an account, so a new account with nothing saved yet kept using the last account's levels and best scores, then uploaded them as its own.
- Fix (`src/games/shared/gameProgress.ts`): the phone copy is tagged with the account it belongs to. When a game opens, another account's progress (or progress of unknown owner, which is everything saved before this update) is removed from the phone, then the signed-in account's own copy is brought back from the database. Signed out, the phone copy is removed too. Progress made before signing in is kept as "guest" progress and can be adopted once, by the first account that has nothing saved. Nothing is uploaded unless the copy belongs to the signed-in account. Applies to Crumbly, Crumb Quest, Cookie Wall Race and Fuse. No SQL.
- Accounts that already received a copy of someone else's progress still have it in the database. `docs/RESET_GAME_PROGRESS.sql` clears chosen accounts by username.
- Other phone-only keys (tour done, sound, saved items, pending guest claims) are not game progress and were not changed. Not yet checked: whether any other screen keeps per-account data in the phone.

## Update 076 (tour points no longer cross accounts)
- Bug: the list of finished tour parts lives on the phone and was paid to whichever account signed in next, so a brand-new account on a phone where another account had done the tour got those points straight away, and its own tour steps then paid nothing. Fix (`tourPoints.ts` `syncTourOwner`): the list is tagged with its account. A visitor's list ('guest') is adopted by the first account that signs in; a list from another account, or with no owner (saved before this update), is cleared. No SQL.
- `docs/CHECK_GAME_PROGRESS.sql` (read-only) lists which accounts hold saved game progress and the Fuse level, so a copied save is easy to spot. Clear it with `docs/RESET_GAME_PROGRESS.sql`.
- If an account still shows a high level after update 075 is live, either the app on that phone is older (Profile shows the update number at the bottom), or the database still holds the copied save.

## Update 077 (weather tips vary)
- The weather tips (hot, warm, cool, rain, sun, calm days) each have three to five wordings. One is chosen per app visit and changes every ten minutes, so the card no longer reads the same every time. Same advice, different words. `src/features/weather/weather.ts`.
- Also in the zip: `docs/FIND_COPIED_PROGRESS.sql` (find and remove copied game progress).

## Update 079 — tabs glide, tour wording, admin links, refund reason
- A pill now **glides** behind the chosen tab (bottom bar, Items/Digital, Create account/Sign in, Discover tabs), passing the tabs in between. The square tap-pulse no longer shows on tabs and the menu. (`src/shared/tabGlide.ts`)
- Tour: wording no longer asks for things you cannot do while the tour is open; intro rewritten; the last button "Let's go" takes guests to sign-up.
- Hold-to-confirm in Rewards now only for spends of 10,000 points or more.
- Community links are edited in Admin → Promote → Community links (SQL 052). The About page reads them from there.
- Cancelling an order asks for a reason and sends it to the student with the refund notification (SQL 052).
- Not done yet: game-completion points in the admin (comes with the Game gallery), reason message for Friend Points store cancellations.

## Update 080 — cards grow into details, calmer tour
- Event, place, news and reward details now **grow out of the card you tapped**; Profile opens as a circle growing out of the avatar. The bottom tabs are unchanged. (`src/shared/lastTap.ts`, `Modal grow`)
- Tour: the "+1 Crumb Point" note is small and translucent at the very top, the guide bubble is slightly see-through, and the games and news wording is clearer.

## Update 081 — fix Profile open glitch
- Profile and Sign in no longer flicker when opened from the top: the circle reveal was replaced by a soft grow and fade. Ad pop-ups now open in the middle and grow from the card.

## Still to do (as of update 077)
- Game gallery after game 4: completing a whole game pays a one-time bonus by difficulty; each level confirmed by the server one at a time, with timing checks and flags. Needs the owner's points per game.
- Vendor accounts: chosen students get a seller account and receive orders without posting.
- Mascot (waiting for the owner's picture); Find a Friend redesign (parked); bolder event cards; dark mode at night; soft location prompt; hidden events; digital items; billboard text.
- "Watch an ad for a hint" in Crumb Quest (awaiting his go); Crumbly and Crumb Quest do not obey the Profile sound switch; Cookie Wall Race has its own flow.
- Find a Friend analysis numbers ("people reached" versus clicks) need explaining.
- Ads: apply to Google and a second network and domain purchase (his to-do); the ad broker is built only after approval.
- Admin switch for who gets order alerts; stronger anti-cheat options (per-minute ceiling, replay of the daily tap log).

## Notes added Dec 13
- `docs/VENDOR_PROGRAM.md`: the owner's brief for vendor accounts (no payments on the platform, no chat, WhatsApp hand-off, server-side redemption).
- Claude Docs made for the owner: "Adding a game to Snacktic: developer pack" (keep it in step with `docs/game-starter` and `docs/GAME_BRIEF.md`) and "App feel: ideas from the videos, and what fits Snacktic" (his cross-check list; one combined update to follow once he marks it).
- Owner preference: bundle several changes in each update instead of shipping small zips.

## Update 078 (feel update: sign-up, taps, numbers, About)
- Sign-up is now three short steps (You, Contact, Password) with a connected progress line, errors that show while typing, a password rule that ticks off, Back, and the form scrolls back into view on each step. Sign-in and reset are unchanged. `GuestProfile.tsx`, `profile.css`.
- Every tap gives one short pulse (`src/shared/tapFeedback.ts`, `.tap-pulse`); a tab or switch that was just chosen pops into place; the page header slides in from the left more clearly.
- The points number in the top bar counts up or down to its new value and pops when it rises (`src/shared/useCountUp.ts`). The first number of a visit shows at once.
- Share preview: Open Graph and Twitter tags and a picture (`public/images/share.png`, 1200 x 630). The picture needs a full address: set `VITE_SITE_URL` (for example `https://snacktic.pages.dev` or the real domain) in Cloudflare Pages, then redeploy. Previews are the same for every link; a different preview per event needs a small Cloudflare function and is not built.
- About Snacktic page (`/about`, linked from Profile and the guest screen) with a Community section that stays hidden until links are added to `src/pages/profile/community.ts`.
- Button labels never wrap (`white-space: nowrap`). The tour bubble height uses `svh`.
- Already in the app and left alone: skeleton loading, empty states, hold-to-confirm on rewards, warm tinted shadows, route slide.
- Not built (decided later or needs a decision): account deletion with a 30-day wait (needs a scheduled job); swipe to dismiss notifications; cards that grow into their details; wipe reveal; theme change spreading from the tap; dark mode at night.

## Update 082
- Tapping the Profile button while already in Profile takes you back to the page you came from.

## Update 083 — students can add events
- Profile → Add your own event (also offered on Discover when there are no events). Students cannot edit after sending, only delete; an admin approves in Admin → Content → Event requests; the student is told either way. Needs SQL 053. The public never sees who sent it; admins do. Max 3 waiting per student.

## Update 084 — student events rules
- Picture is required (cropped to 16:10), plus name, description, type, start, end and place. Contact optional. First visit shows a guide (how it works, picture shape). Admins choose the final type and the Crumb Points while approving, and see the picture. The Add your own event button is hidden for admins. SQL 053 was updated: run it again (safe).

## Update 085 — event form in four steps
- Adding an event is now four short steps with a filling progress bar (Picture, About it, When & where, Contact), each checked before Next. Pen names for the anonymous feed come with that feature (a pen name lasts one week).

## Update 086 — Anonymous nights (part A: the feed and the privacy)
- Profile → Anonymous nights (`/anonymous`): moody feed of posts with a view count only. Posting opens Friday 9pm to Sunday night (Lagos), 3 posts a day, 10 to 1000 characters, two short steps with a progress bar. Posts vanish after 7 days. A pulsing ring appears around the profile button while it is open.
- Privacy: a post stores a random secret ID, not the account. The owner-only link (secret ID to account) is erased 3 days after someone's last post; the owner can download it first. Other admins never see secret IDs. SQL 054.
- Reports: 5 different reports hide a post; admins can hide, show or delete. Admin → Control → Anonymous nights (owner also has: feed on/off, open now for testing, notify everyone, lookup and CSV download).
- Ads are mixed in after every 3rd post. Part B (later): slowly rising view counts on chosen posts, nicer design, a "show on my Home" option, events mixed in.

## Update 087 — Anonymous nights round two, Terms of Service
- Pen names are back: optional, 3 to 24 characters, owned for good by one account, nobody else can take one. Secret IDs are now permanent (one per account, never erased); only the owner can see them. SQL 055.
- Posts up to 2000 characters. New posting steps (write, who are you tonight, review). Night-sky design with colour-varied cards. Ads come after every 3rd to 5th post at random.
- Owner can boost a post's views (extra views appear slowly over N days). Admin → Control → Anonymous nights. Owner also sees accounts that share one phone (random device code noted at sign-in; best effort).
- Profile ring fixed (a pulsing shadow; status rechecked every minute).
- New Terms of Service page (`/terms`), required tick box when creating an account, Terms link in Profile. Privacy notice updated for anonymous posts and device codes. Have both reviewed by a lawyer before public launch.
- Not yet: existing students have not accepted the terms (a one-time prompt could come later), Google sign-in skips the tick box, events mixed into the anonymous feed, "show on my Home".

## Update 088 — Game fixes, Anonymous night look, Profile tidy-up
- Ads before game retries last 40 seconds, and only count while the app is on screen (leaving pauses the timer). SQL 056 makes the server insist on 39 seconds.
- Hearts: the saved-progress time now uses the server clock, so a wrong phone clock can no longer bring back a lost heart. Pull-to-refresh is blocked while a game is open. Note: a determined person using browser developer tools can still tamper with a page; fully server-side hearts is a later step.
- Anonymous nights: whole screen goes dark, readable title. Admin tab moved to Content, with a card comparing real views to boosted views.
- Profile: Anonymous nights sits right under your name with a "Show on my Home" switch (a card on Home shows one recent anonymous post). Add your own event is next to it, Send points is folded, Account links moved into Settings and account.
- Terms and Privacy no longer say the owner can link a post to an account or share it with authorities (owner's decision for now; discuss with a lawyer).

## Update 089 — Saved events, reminders, dates, messages panel
- Profile: Add your own event now lives in Settings and account; "Show on my Home" is a normal tick box; a Saved events page (`/saved`) lists hearted events soonest first, with filters by the day the event happens (next 7 days, next 30 days, pick a date). No limit on how many.
- Reminders: when the app is opened, hearted events starting within 2 days get one message each (SQL 057). They arrive when the student opens the app; reminders while the app is closed need a scheduler and push (later).
- Discover: Filter has "Pick a date"; search now matches every word typed, ignores accents, and also looks at the category and weekday.
- Messages panel redesigned (padding fixed so the header is no longer clipped, a close button, a dot for new items, tap a row to open it).
- Anonymous nights: twinkling stars; views now count once per student per post (SQL 057); a Boost views card at the top of the admin page.

## Update 090 — Dark mode, anonymous feed look, events in the feed
- Dark mode for the whole app: Profile → Settings and account → Appearance (Light, Dark, Automatic). Saved on the device. Done by swapping the brand palette, so a few small spots may still look odd; tell us which.
- Anonymous nights: timeline-style feed (avatar on the left, name and time, text, views), a "Most viewed this week" post pinned on top (once a post has 10 real views), and an upcoming event mixed in every 6 posts (never games).
- Not done: server-side hearts for games, a list of who viewed a post (would reveal who read what; only counts exist).

## Update 091 — Clean-up round
- Tapping the heart on an event (or place, shop) now pops up a heart with "Saved" and where to find it; buttons say Save/Saved instead of Like. Discover's filter has headings (When / Show), "All types" and "Saved by me".
- Saved events page uses a Filter button (all, next 7 days, next 30 days, pick a date).
- Appearance picker uses icons: sun, moon, "Same as phone".
- Dark mode: text on orange buttons (daily reward and others) stays dark and readable.
- Anonymous nights: posts are separate cards with space between; long posts (over 320 characters) are cut short with "Read the full post", which opens the whole text; the "Share something" box text is readable again.
- Planned later: an ADVANCED tour (where to add events, saving events, anonymous nights, dark mode and other extras). The basic tour stays short and is not extended.

## Update 092 — Crash fix, saved news, share
- Fixed: refreshing the Anonymous nights page crashed (a hook sat below the signed-out early return). 
- Saved page has Events and News tabs; the heart on a news story also pops "Saved". The pop-up says just "Saved". Saved news only shows stories still in the news feed.
- Tour text readable in dark mode; last tour step points to Profile for more features.
- Anonymous posts have a Share button: shares a picture card (phones that allow it) or text with the link.
- Later ideas (cosmetic): Automatic dark mode that slowly shifts colour through the day; "anonymous threads" (a private link you share, replies hidden until at least 3 people answer); a reminder when you open the app about saved events and news; the advanced tour.

## Update 093 — Game gallery
- Games page has a "Game gallery" card (shown once the gallery has a game). A small message explains it, then opens `/gallery`: each game shows level progress, points and badge; badges you earned are listed on top.
- Server confirms levels in order, not faster than one every 2 seconds. Finishing the last level gives the completion points once (SQL 058, kind `gallery`) and the badge. Replays give nothing more.
- Admin → Games → Game gallery (owner): add the built-in 10-level test game in one tap (`public/games/gallery-test.html`), switch a game off/on, change it, remove it, and clear your own progress to test the badge again.
- A gallery game is a page in `public/games/` that sends `{source:'snacktic-game', type:'level', level:N}` and listens for `level-saved` / `level-error`.
- Anonymous posts: Report is now a small flag in the top-right corner, and Share sits on the right of the row.
- docs/LATER.md: reminders (password reset check, advanced tour, anonymous threads, etc.).

## Update 094 — Games page look, gallery fix
- Games page: gradient banner, poster-style game cards (picture or a coloured tile with an emoji, one-line description, full-width Play button) and a "2-player games, coming soon" teaser.
- SQL 058 now ends with `notify pgrst, 'reload schema'`; `058b_reload_schema.sql` does the same on its own (fixes "could not find the function ... in the schema cache").
- Next idea (discussed, not built): 2-player games. Plan: meet in person, both accounts confirm the match by code/QR, play on one phone, both confirm the result; both earn points, the winner more; max 3 matches a day with the same person; accounts on the same device cannot be paired (device codes already exist from SQL 055).

## Update 095 — Build fix
- Update 094 failed to build on Cloudflare because of an unused import in GamesPage (TS6133). Fixed. Lesson: the type check for unused imports must be part of the gate (done below).


## Update 096 — Badges
- Each gallery game has its own badge: name, symbol and colour (SQL 059). Earned badges are shown as medals under "My badges" on the Profile. Finishing a game pops up the medal and the points.
- Gallery page uses the same square poster cards as Games, with ads between rows and at the bottom.
- Anonymous Share button uses the classic three-dots share icon.
- Keep the test badge ("Test Champion") for the first two weeks of launch, then remove the test game.
- 2-player games stay outside the Game gallery (their own section).

## Update 097 — 2-player Connect 4 (online, two phones)
- Games → 2-player games: one student taps "Get my code" (6 digits), the other types it on their own phone. The server holds the board, checks every move (turn, full column, four in a row, draw) and pays both players when the match ends (SQL 060, kind `duo`).
- Rules enforced by the server: accounts that share a phone (device codes from SQL 055) cannot play each other; the same two students can play at most 3 matches a day; a code lasts 15 minutes; if a player leaves for over a minute the other can end the match and win (no win bonus, play points only).
- Points (editable in Admin → Games → Game gallery → 2-player matches): 2 each for a finished match, +5 for the winner, at most 6 paid matches per student per day, 3 per pair per day.
- The page asks the server for the board about once a second while it is open (simple and reliable; real-time push can replace it later). No QR code yet: the code is shown and can be shared by the Share button.
- Fixed: the bottom bar turned pale on the Anonymous night screen.
- Next for 2-player: use the owner's own Connect 4 art/sounds, QR code, a location check, and more games.

## Update 098 — Play Together, numbered badges, livelier pages
- Play Together (was "2-player games"): the host shows a QR code, the friend scans it with the phone camera and joins at once (route `#/duo/join/CODE`; the 6-digit code still works). Codes last 10 minutes. The same pair can keep playing after 3 matches a day, but those matches earn no points (SQL 061).
- Crumb Four look (cookie and berry discs, wooden board, drop animation, crumb shower on a win) and a "Play the computer" practice page (`public/games/crumb-four.html`, no points).
- Badges: every badge has its own shape and pattern made from the game id, a number ("No. 3 of 10") and a private code, stored on the server. A game can have a limit; after it, finishing gives points but no badge. Tap a badge on Profile to see its details. Admin shows how many were given out.
- Profile: My activity, orders and digital rewards are one folded section; "Games completed" added.
- Banners: page headers and the Rewards points card are gradient heroes; Anonymous gets aurora, a shooting star, a status chip and per-pen-name avatar colours.

## Update 099 — Play Together redesigned
- Play Together is a lobby with one card per game (`DUO_GAMES` in `duoService.ts`). Each game has its own menu: Play a friend, Play the computer, How to play. Back always goes one step back.
- Your open match is remembered (SQL 062 `duo_my_active`): leave and come back and the lobby shows "Your match is waiting / live". This fixes being locked out of your own match.
- Computer practice has no "2 players" option; difficulty is chosen by swiping cards.
- Match screen: player cards with a glowing turn marker; polling is gentler (4s on your own turn, 2s while waiting for a scan, 1.2s while the friend thinks).
- Game gallery card opens the gallery directly; the explanation shows once per account.
- Rewards points card: gold coin removed.

## Update 100 — fixes
- Play Together cards were invisible in dark mode (used a colour name that does not exist): fixed. Same for the badge code box.
- Service worker version bumped (v4): the old Crumb Four file (with "2 players") was being served from the phone's saved copy on the first open after an update.
- `docs/DESIGN_RULES.md` written; mascot pictures saved in `docs/mascot/`.

## Update 101 — Mascot and design pass
- The Snacktic mascot (owner's artwork, cut out in `public/mascot/`) replaces the cookie guide in the tour: big hello on the first and last step, a matching pose on every step (whoa when you tap the wrong place, yay when you earn points).
- The mascot also appears: empty lists (hm), errors (ouch), daily reward bar, retry screens, ad-wait (sleepy), game results (Crumbly, Fuse, daily results), Game gallery finish, Play Together waiting and end of match. Crumb Quest, Cookie Wall and Fuse failures keep their own villains.
- Design pass: Home weather is a gradient hero; the daily reward bar and card are gradient (the old gold border is gone); Billboard posts have a coloured top stripe per layout, bigger titles, button-style links and a pill Share; Play Together waiting screen is a hero.
- Service worker version v5 so phones fetch the new game files.
- Not done yet: People section, Rewards claim area beyond the points card, the "mascot carries page X" idea (owner to explain).

## Update 102 — The mascot comes alive
- `MascotRig` (shared/components): the mascot built from the owner's separate parts (body with the face painted out, 9 pairs of eyes, 12 mouths, cheeks). It blinks, bobs, changes expression, looks toward things, leans, and moves its mouth while it talks. Files in `public/mascot/rig/`.
- Tour: the guide talks (mouth moves while the text types), looks and leans toward the glowing spot, shows surprise when you tap the wrong place, sparkles when you earn points, and loves it if you tap the mascot.
- Loading: the mascot chewing replaces the cookie with falling crumbs.
- Play Together: one dark room scene for lobby, game menu, waiting and match, with the mascot as host in a speech bubble that reacts (your turn, friend thinking, win, lose, draw).
- Billboards redesigned as feed posts (avatar row, edge-to-edge picture, quiet link row); the coloured stripes are gone.
- Weather card is slim again (one short row).
- Not done: arm pointing (the arm pieces need a proper rig), decision on one shared tag and gradient style across Discover, Games and Rewards, Rewards claim area.

## Update 103
Removed tap sound on event cards/saves; one banner family (Discover, Billboards, Games, Rewards, weather: same size, soft circle, calmer gradients); jogging non-talking loading mascot; idle mascot winks/breathes; profile hero restyle; closed-match screen has mascot + way back; Fuse resize hardening (orientation, visualViewport, delayed re-measure); service worker v6.

## Update 104 — Special badges (SQL 063 + 064)
- Saved news now stays: hearting a story keeps a copy on the phone, so it remains in Saved after it leaves the live feed.
- SQL 064: badge types with abilities, limits (serial numbers, server-enforced), claim, pass on (receiver must accept, 100-day lock before it can move again), owner take-back for badges marked reclaimable, activity log, `has_ability()` for server checks. Admin badge = admin access, Helper badge = content editor access (Billboards and Events); existing admins/editors receive their badge automatically. Seeds: Admin, Helper, Ambassador (10), Playmate.
- App: pop-up to claim a badge, "My special badges" on Profile (abilities in plain words, pass on, accept/decline), admin "Special badges" page (types, give by email, take back, who holds what, activity).
- Not yet wired: Playmate auto-award (20 different QR matches) and hiding the typed code for non-holders; Helper announcements access (editor role still sees Billboards and Events only).

## Update 105 — badges finished (SQL 065)
- A badge not claimed within 3 days is withdrawn (goes back to the owner, logged). Can be given by email or username; offered badges also show in Profile with a Claim button.
- Play Together: joining by scanning the QR is the normal way; typing a code needs the Playmate ability (`can_use_codes`). Playing 20 different people by QR offers the Playmate badge automatically.
- Helper (content editor) can also manage Announcements.
- `robots.txt` asks AI/scraper bots to stay out (but lets them read `llms.txt`); `llms.txt` is a short description for AI assistants. Real blocking needs Cloudflare's "Block AI bots" switch.

## Update 106 — admin fixes (SQL 066)
- Admin area readable in dark mode (it forced a light page colour under dark text); welcome card text fixed.
- Team page: "Make admin" / "Make content editor" now offers the matching badge (claim within 3 days; access starts on claim); removing access takes badge and access at once. "Helper" renamed "Content editor" everywhere visible.
- Next: Early Bird badge (first to open something) + early reward price cuts; tap a badge for its perks; then behaviour profiles.

## Update 107 — dark-mode back button for good, Team page honesty
- The tour bubble (always a light card) now uses a fixed light palette for everything inside, so Back/Next/Skip stay readable in dark mode. Same fix on the admin welcome card. RULE: any always-light card must set its own token palette (see DESIGN_RULES.md).
- Team page checks that a badge was really made when giving admin/content editor access, and says so (with the SQL to run) when it was not.

## Update 108 — badges shelf (SQL 067)
- Profile "My badges": a shelf of medal tiles; tap one for its perks in plain words; "Pass this badge on" is inside the details; "Earn more badges" explains and links to the Game gallery. Claiming a badge refreshes every badge list at once (fixes "still shows claim" and "not in my list").
- SQL 067: everyone already admin/content editor gets their badge; badges report the access they give. check_migrations 054 row no longer wrongly says false (055 replaced post_anonymous; do NOT re-run 054).

## Update 109 — one badge shelf
- Profile has ONE "My badges" section right under the profile card: special badges (Admin, Ambassador, Playmate...) and Game gallery badges (e.g. Test champion) together; each opens its own details. Offers and incoming transfers sit above the shelf. The old separate shelf lower down is gone.

## Update 110 — scan to join, install on iPad (SQL 068)
- Play Together: "Scan a friend's QR code" opens the camera (same scanner as Find a Friend), reads our match link and joins as an in-person (QR) join. The typed code is hidden on the host's waiting screen unless they hold the Playmate ability.
- Playmate needs `playmate_threshold` different QR opponents (setting; starts at 2 for testing; set to 20 later: `update public.app_settings set value = '20' where key = 'playmate_threshold';`).
- Install: iPads report themselves as Macs, so the app told them to look for an address-bar icon; now they get the Share → Add to Home Screen steps (also for push). Desktop steps mention Safari "Add to Dock" and that Firefox cannot install.

## Update 111 — hidden owner (SQL 069)
- `profiles.hidden`: the owner's account is hidden by default; hidden accounts are left out of the team list admins can see ("The team" tab for admins) and the Find a Friend leaderboard. Emails are shown only to the owner (Students, Team) — except order/redemption details an admin needs to deliver, so order with a front account.
- Plan (not built): a "master admin" front account with most owner powers; simplest route is giving that front account the owner role (is_owner() is role-based) while the real account stays hidden.

## Update 112 — Founder badge (SQL 070)
- Badge names/ids are cleaned automatically (spaces, capitals, symbols no longer break the slug check); the id is filled in from the name.
- One-of-one Founder badge (👑, cannot be passed on or taken back) created and given to the owner account.

## Update 113 — Early Bird (SQL 071)
- First person ever to open an event, place, shop, story or reward is offered the Early Bird badge (once per person; admins/editors/owner and second accounts on the same phone never earn it). A phone reports each item once.
- Early Bird holders see/buy discounted rewards 48 hours before the discount's start date; their card says "Early Bird 20% off". Schedule discounts with a start date in the rewards admin to use it.
- Not tracked yet: billboards and games (to add).

## Update 114 — Early Bird for games
- Opening any game (arcade or gallery) now counts for Early Bird, once per phone per game. No SQL needed (071 already accepts `game`).
- Plain-words label for the `early_discounts` ability.

## Update 115 — Behaviour profiles (SQL 072)
- Each signed-in phone keeps counts (seconds per section, things opened by kind, games, interest tags, notification taps) and sends ONE summary per finished day (`submit_behaviour`, counted once per day, never for the hidden owner).
- Server keeps a short profile per person (`behaviour_profiles`, audience student/vendor ready), deleted with the account; `my_behaviour_profile`, `behaviour_average` (for new people) and `delete_my_behaviour` exist for the personalised feed (next step).
- Owner tab "How people use it": group totals, "N people did this", CSV download. No names.
- Notification taps counted (service worker v7).
- Privacy notice now says usage is collected.
- Still to do: use the profile to personalise feed/rewards/ads; ad audience (general / students / vendors).

## Update 116 — Personalised feed from the server profile
- A new phone or new account now starts from the person's own server profile (their interest categories), or, if none yet, the average of everyone (gentle weights). Once the phone has learned its own interests it takes over. Guests keep the plain order. Every 4th card is still a deliberate surprise.
- No SQL (uses 072).
- Ads and rewards matched to profile come with the vendor update (ads need audience/categories first).

## Update 117 — Vendor accounts, step 1 (SQL 073)
- Owner tab "Vendors": make an existing account a vendor (team accounts refused), link/unlink ads, remove.
- A vendor sees a separate screen (no student app): accepts the partnership terms once, then "My ads" with views, people reached, taps, tap rate and a daily chart for only their own ads. Never student identities or points.
- Vendors also feed behaviour profiles as audience 'vendor'.
- Next (step 2): vouchers with unique codes, WhatsApp message, vendor verify/redeem, vendor tour, reports with screenshots, ad audience (students / vendors / all).

## Update 119 — Vendor rewards in YOUR store (SQL 075; skip 074)
- Corrects update 118. The Rewards store stays the owner's: make the reward as usual (picture, description, price, stock, limit per person), then Admin > Vendors > "Link a reward". Students see it in the Rewards store (Digital tab) and buy it with Crumb Points. They get one unique code (SNK-XXXXXX) and a WhatsApp button to the vendor with the message written. Buying again is allowed unless the reward has a per-person limit. "My vouchers" on the Rewards page keeps every code.
- Vendor: "Check a voucher" (paste the code the student sent → valid/used/expired + student username → Mark as used), "My rewards" (bought / used / stock / stays up until), "Ask to end this reward" with a reason. Before the agreed time the owner decides (Admin > Vendors shows requests); after it, it ends at once.
- A linked reward must stay up 30 days by default (the owner sets the days when linking). Vouchers stay valid 60 days after purchase, even if the reward ends.
- Update 118's "Student deals" on Home is removed. Parties never first (guests and new accounts) stays.
- Still to do: vendors see what's popular; student report with screenshot; ad audience; vendor tour (last).

## Update 122 — New look (UI polish layer)
- One new stylesheet, `src/styles/polish.css`, scoped to `html[data-look='polish']`. Same colours and layout; adds soft card depth, one corner family, button press feedback, a clearer current tab, accent bars on section headings, pill "See all", a roomier weather card, gentle entrance for the first feed items (off for reduced-motion), a consistent focus ring, a faint warm glow at the top of pages.
- On by default. Profile > Appearance > "New look" switches back to the classic look (saved on the device). To remove the layer for everyone: delete the `import './styles/polish.css'` line in `src/main.tsx`.
- No SQL.

## Update 123 — New look, bolder pass + narrow-phone fix
- Fixed: on phones 360px wide or narrower the top bar was too wide and the round profile button was cut off (both looks). Tighter spacing and smaller controls on narrow phones; the share button hides below 340px.
- New look (still behind Profile > Appearance > "New look"): floating rounded bottom bar, frosted top bar with an orange ring on the profile button, bigger/heavier page titles, taller glossier banners, 26px card corners with depth instead of outlines (light mode), taller bolder buttons with a lit orange, segmented tab switcher, snapping rails, soft page fade-in.
- No SQL.

## Update 125 – Profile redesign (Snack Pass)
Signed-in Profile rebuilt from the owner's UI skill: the "Snack Pass" ticket (tilts and catches light under the finger, avatar squashes on tap, points are the biggest thing, perforated stub with Spend points / Send points), two big tiles (My activity, Saved events) that open a sheet under the pass, badges, invite, anonymous nights, install. Your details moved into Settings and account. Navigation and other pages untouched. Guest profile (sign-up) not redesigned yet.

## Update 126 – Profile redesign, whole page
Second pass using the owner's ui-interaction-design skill (problems listed, fixed section by section). One system under the Snack Pass: daily reward under the pass, tiles, badges as a shelf (ghost medals when empty), Invite + Anonymous nights as rows, settings grouped into five rows that open in place (Your details, Notifications, Look and sound, Get the app, Help and about), full-width admin/sign-out, version. Tour and legal links moved into Help and about for signed-in users. Page arrives top to bottom once. Navigation untouched.

## Update 127 – Profile becomes the centre (SQL 076)
Facebook-style header: banner colour, big profile picture (upload from the camera button, resized to 320px on the phone, stored in the public `avatars` bucket), nickname, role tag, one-line bio, small numbers (points, badges, friends joined), Edit profile and Send points. Pinned tabs: Overview, Badges, Activity, Settings. Email is never shown. Looks: the Sticker look carries every thick border and hard shadow; Soft and Classic are clean thin lines (one set of CSS variables per look). Anonymous nights row cleaned up, Look and sound icon redrawn. `ProfilePass.tsx` is an empty stub (zips cannot delete). LATER (owner's list): profile themes, backgrounds, frames, animated profiles, premium layouts, custom colours (sold in Rewards as digital items); searchable public profiles; private chat; Billboards like Twitter (points instead of likes, 2-10 per tap, admins any amount, thread replies, view counts); owner-controlled displayed view/point numbers.

## Update 128 – Profile placeholders
Tabs now: About, Posts (Posts / Reposts / Saved-private), Games, Badges, Settings. "Soon" rows for Connections, Customise your profile, campus, feed choice and interests visibility. My activity moved into About. Full plan in docs/SOCIAL_SPEC.md.

## Update 129 – Spread (the feed), part 1 (SQL 077)
New "Spread" tab inside Billboards: text posts up to 500 characters with up to 4 pictures (shrunk on the phone to about 1080px / under 380 KB), edit and delete your own, real views (each signed-in person once, never the author, counted after a post is on screen for a second), a per-post switch to hide views from others, the owner's slow view boost (same idea as Anonymous; real and shown stored separately), and an owner setting "show view counts from N views". Posts leave after 60 days. Owner tab "Spread" in admin. Not yet: contributions (point transfers, 3-minute undo, 7-day claim), replies, reposts, saves, view payouts, ads between posts, guaranteed first audience, campus, Anonymous hide-views switch, launch budget. See docs/SOCIAL_SPEC.md.

## Update 130 – Spread, part 2: contributions (SQL 078)
Coin button on every post = a transfer of Crumb Points from the giver (default 2, chosen in Profile → Settings → Points per tap; students 1 to 10, team any amount from their own balance). Everyone sees only the post's total; nobody sees who gave. Undo within 3 minutes. The poster can Claim once the post is 7 days old and has 14 days to do it; unclaimed points expire (they are not given back; update 131); deleting a post refunds unclaimed givers. Owner rules in admin → Spread. Spread is now the default tab (the old Billboards are labelled "Featured"); the feed is a flat Twitter-style timeline. Edit profile shows a live banner preview. Not yet: view payouts (small, capped), replies, reposts, saves, ads between posts, first-audience push, launch budget, Anonymous hide-views switch, campus progress bar (each campus fills a shared bar that unlocks a special event or ability).

## Update 131
One section: Billboards and Spread are merged and named Spread (nav label, page title). Official posts appear inside the timeline after every 4 student posts. Tap the coin again within 3 minutes to take your points back (no separate Undo). SQL 079: unclaimed points expire after the claim window instead of going back. index.html: the "did not open" screen first clears saved files and reloads once by itself, and shows the first error it saw. Next: reposts (a repost is the reply), private saves, view payouts, ads in the timeline, Anonymous timer, Rewards cosmetics.

## Update 132
Spread redesign. X-style rows; hearts replace the coin; one give per person per post (admins too; tap again within 3 minutes to take it back). Full-screen composer opened by a + button that shrinks while you scroll. Snacktic account (SQL 080): mascot avatar, Official tag, own profile page, owner picks which admins can post as it (admin > Spread), bio and banner editable there. Next: Rewards cosmetics shop plus an admin page to add cosmetics, reposts, saves, view payouts, ads, Anonymous timer.

## Update 133
Spread: heart moved to the middle of the action row (repost, heart, views) like X; a small message appears after giving ("your points went into this post's pool"). + button hides on scroll down and returns on scroll up. Pictures keep their own shape. Reposts: a repost is also a reply, shows the original underneath, counts shown. SQL 081: unclaimed points go to the Snacktic pool (owner sees the total in admin > Spread); deleting before the claim window still refunds givers. Cosmetics: `src/cosmetics` registry + `docs/COSMETICS_GUIDE.md` so John Paul can code items and send them. Service worker v8 so old phones drop stale saved files. Not done: Anonymous timer / events scheduler, Rewards shop wiring.

## Update 134
Spread rebuilt around X. Action row: respond, repost, like, views, save. Respond makes a post linked to the one it answers; the thread page shows the chain in order (A, B, C), with responses underneath. Repost is one tap and appears in the Reposts list of the person's profile only. Save is private (Saved list, only you). Tapping a name or picture opens that person's page (Posts, Reposts). Your own profile Posts tab shows Posts, Reposts, Saved. Snacktic page has an Edit profile button for the owner. Anyone can give points to a Snacktic post. The "points went into this post's pool" message shows only once per phone. SQL 082. Section name is still "Spread" (owner dislikes it; waiting for a new name).

## Update 135
Dark mode is true black everywhere (no purple tint); Sticker dark shadows are neutral grey. The feed follows Threads: a "What's new?" row on top, actions on the left (heart, respond, repost), views as quiet text on the right, Save lives in the ••• menu, several pictures swipe sideways. Composer reads like a new thread. The Spread banner and the old Billboard cards are gone; nav label is now "Feed" (name still open). New shared `ImageFit` (one picture, drag and zoom inside the exact shape, grid) used for profile pictures and the event picture (shape constant EVENT_PICTURE_ASPECT in admin/pages/EventsPage.tsx, currently 16/10). `PhotoViewer` opens profile pictures full size. Next: vertical event and ad cards, colour/section decisions, Rewards shop, Anonymous timer.

## Update 136
Feed turns immersive: top bar hidden while you are in it, a slim Snacktic logo bar, pure black with slow stars in dark mode, clean white in light mode. Action row: respond, repost, like (middle), views with the chart icon; bookmark moved to the top of each post. + button is pistachio green. Old Billboard posts are copied into the feed as Snacktic posts (SQL 083; their pictures keep their old place, prefixed "pic:"). Anonymous nights keeps its purple. Take the tour has its own row on the profile About tab. Reference screenshots from the owner are in docs/reference/feed.

## Update 137
Fix: old Billboard posts that moved into the feed were closed at once because of their age ("post not available"); they now count from the day they moved (SQL 084, also reopens any closed by mistake). A response now shows the post it answers above it with a thread line; if that post is itself an answer, "Show this thread" opens the whole chain. Feed bar gets a profile button; your picture shows in the What's new row and the composer. Leaving a thread: swipe in from the left edge, or tap Feed in the menu. Next (138): event cards (vertical, cropped preview, full-screen details) and ads that keep their own shape.

## Update 138
Fix: the full-size profile picture and the composer now open on top of everything (they were drawn underneath the feed's own layers). Speed: the moving star layer no longer repaints every frame (only a slow fade), and the dark dimming filter is off for feed pictures.

## Update 139 (speed and the post menu)
- Three-dots menu only appears on your own posts; one menu open at a time; closes on scroll, outside tap or Escape.
- Pages, the admin area and the vendor area are downloaded only when opened (`src/core/lazyPage.ts`); main tabs are fetched quietly when idle. Home stays in the first download.
- Save and repost taps update the post on screen instead of reloading the whole feed.
- Small pictures for the mascot avatar and logo (were 340 KB and 245 KB). Feed pictures are cached for a year and smaller (max 250 KB).
- Google fonts no longer block the first paint. Balance and notification checks every 90 s instead of 45 s and 60 s. Service worker v9.
- Next: events and ads cards (was planned for 139).

## Update 140 (fewer requests, smaller pictures)
- `src/services/requestCache.ts`, plugged into the Supabase client: identical reads at the same moment share one answer; settings, categories, rewards, news, events etc. are remembered 30 s to 5 min; any change (post, claim, edit) forgets everything. Per signed-in person, memory only. Unit-tested with a fake fetch.
- Event, place, shop, reward and bonus cards show a small copy (`t/<path>` in the event-images bucket, about 30 KB). New admin uploads make it automatically. Admin > Events has "Make small previews for older pictures" for the old ones. Without a small copy the card falls back to the full picture and remembers that on the phone.
- Mascot pictures are WebP now (2.6 MB to 0.45 MB; the biggest went from 310 KB to 42 KB). The old PNG files are still in the folder, unused.
- Feed pages are 10 posts. feed_settle is called at most every 10 minutes per phone. Play Together asks for moves every 2 to 4 s instead of 1.2 s.
- Guests see "Sign in to see the Feed" instead of the "not set up" message.
- Version 140, service worker v10. No SQL.
- Next: one "app start" call for the housekeeping calls, Realtime for Play Together, pictures through Cloudflare, events and ads cards.

## Update 141
- The Feed loads by itself as you scroll (no "Show more"). Up to 4 older, well-viewed posts are mixed in near the top, different on every visit. "You're all caught up" ends the list.
- Guests can read the Feed. Like, repost, save and reply say "Create a free account". A "Sign up free" pill sits in the top bar.
- The bottom menu slides away while scrolling down in the Feed and returns on scroll up.
- Sign-up banner: Google first, email second, "Look around first".
- Run supabase/085_feed_guests_and_fresh.sql. Version 141, service worker v11.

## Update 142
- Events are tall 4:5 cards (two across on phones) with a countdown, an "I'm going" button, save and share. Tapping opens the event full screen; About, When and where, and Contact swap in place.
- "I'm going" is the repost for events: it shows under a new "Going" tab on the profile, and the card says who else is going (the owner is never named). After tapping it: "Who would you go with?" and a picture share card.
- Home now shows the Feed posts (likes, reposts, points) instead of the old Billboard cards. Weather icons are drawn, not emoji.
- Run supabase/086_event_going.sql. Version 142, service worker v12.
- Later: Discover redesign (trailers, big cards), event pictures at 4:5 in the admin form.

## Update 143
- Event pictures of any shape (including old 16:9 ones) show whole, on a soft blurred copy of themselves, in a compact near-square card. No cropping.
- Home mixes an event, a place or a game card in after every 3 posts; the Feed does it after every 8. Same cards, chosen at random each visit.
- No SQL beyond 086. Version 143, service worker v13.

## Update 144
- Discover: no banner. A search glass opens the search box; the section pills sit beside it. Events are big cards, one per row, grouped as Happening now, Today, This week, Later with counts.
- "Happening now" says when it ends ("ends Tue 29 Dec") instead of "5 days left". See docs/BATCHES.md for the work plan.
- No SQL. Version 144, service worker v14.

## Update 145 (batch 1)
- Places and Shops keep their original card size again (the small-card rule was too wide).
- Saving an event shows "Saved. Only you can see it." The Going tab shows big cards.
- Home reminds you of events you are going to, 2 days before and on the day (shown when you open the app; real phone notifications need the scheduled job, batch 8).
- A major announcement stays at the top of every page until opened and "Got it".
- Share button on every post (phone share sheet, or copies text).
- No SQL. Version 145, service worker v15.

## Update 146
- Replies: the post answered shows full size with a clear orange line; the reply sits under it, indented and smaller, joined by a curved line. Responses inside a post are indented behind the same line.
- Opening a post ends with "More from the Feed", so you keep scrolling instead of being locked in the thread.
- Saving an event just says "Saved". Other cards show up in the Feed after every 12 posts (was 8).
- Discover is for non-game things (events, places, later short stories); the Feed and Games stay focused. No SQL. Version 146, service worker v16.

## Update 147
- Replies look like Threads: the reply is the main post, and the post it answers is a small bordered box inside it (avatar, name, a short summary, first picture). Tap the box to open that post. The orange lines are gone.
- Still to do: show when the answered post was written (needs a small SQL change, 087).

## Update 148 (batch 2)
- Admin > Spread: "Remove all old Billboard posts" (owner, SQL 087) and a Delete button on every post.
- Ads now appear in the Feed and on Home: the first card mixed in is an ad when one is live (never cropped, "Ad" label).
- Run supabase/087_clear_old_billboard_posts.sql. Version 148, service worker v18.

## Update 149 (batch 3)
- Connections, no friend list: two people are connected when they played Play Together together, or one shared an event link and the other tapped "I'm going" from it. Event cards say "Ade is going. You are connected."
- Sharing an event sends a link (?ev=...&ref=...). Opening it goes to Discover and opens that event.
- Run supabase/088_connections.sql. Version 149, service worker v19.
- Still to do in batch 3: share card redesign (needs screenshot), event creator, Anonymous nights timer.

## Update 150 (profile)
- Profile > Games: Recently played, Personal bests (best score, plays) and a Share button per game. From the person's own plays, no SQL.
- Banner: use your own picture (cut to a wide strip, small file) as well as the colours. Needs supabase/089_banner_pictures.sql.
- Connections include anything done together: Play Together, a shared event link, and (to build) a shared post.
- Dropped from the plan (not asked for): Anonymous nights timer, event creator. Amebo badge = read every post of one Anonymous night.
- Still open on Profile: connections list/QR, customise (frames, effects), interests, "Your feed", campus, daily and local leaderboards.

## Update 151
- Profile > Settings: "Your feed" (choose Events, Places, Games between posts; pick the kinds of events and places you like, which are shown first) replaces the two Soon rows. Ads and announcements always show.
- Messages when you press things: a small bar at the bottom says "Working…", then what happened. Used on post likes, reposts, saves, claims, "I'm going", and every Admin > Spread button. More screens to follow.
- Backlog notes: badge "Event Creator" (e.g. after 100 events, skip the approval queue); Anonymous nights open on Fridays (maybe renamed "Experience Night"); campus picker last.
- No SQL. Version 151, service worker v21.

## Update 152 (badges)
- Earned badges (SQL 090): Night Crawler (open the app 9pm to midnight Nigerian time; full-screen moment; unlocks dark mode, which is locked until then; the team always has it), Amebo (shh emoji; scroll past every post of an Anonymous night, at least 5), Event Creator (100 approved events). Each can be hidden. Others see the ones you did not hide, as emoji on your profile page.
- To do: Event Creator should also skip the approval queue (needs a change to submit_event).
- Run supabase/090_earned_badges.sql. Version 152, service worker v22.

## Update 153 (games look, places, like fix)
- Fix: tapping the heart, views or claim row of a post no longer opens the post (own posts used static spans that bubbled to the card).
- Games hub: whole-card poster tiles with press feedback, one lead game, gallery progress ring, Play Together card with two cookies meeting.
- Game gallery: same poster tiles with a level bar in each game's colour.
- Play Together: "how it works" three steps, big Scan button, press feedback.
- Places: Directions button under each place card (card size unchanged).

## Update 154 (badges v2)
- SQL 091. Earned badges now sit on the same "My badges" shelf (tap for details, no "how to earn" text). Any badge can be hidden from your public profile.
- Other people's profiles show their visible badges (Admin/Helper badges and the owner never show).
- Dark mode is locked for everyone, admins too, and is not even listed in Look and sound until Night Crawler is earned. Per account, not per phone.
- Event Creator: 100 approved events sends a request; an admin approves it (admins/owner cannot earn it). Admin-only panel in Profile > Badges shows requests and how each badge is earned.
- Directions button now sits inside the place card.
- Later: customise your feed, notifications and newsletter. Detective badge (shows names of all badges, never how) - qualification undecided.

## Update 155 (Detective, share badge, Feed learns interests)
- SQL 092: Detective badge. Open every page (each for 2.5 s) to earn it; admin pages never count. Holders see every badge name (never how). A new page added with `owner_add_detective_page` removes the badge from everyone until they find it ("A new page appeared" message once).
- Share badge as a picture card (no how-to-earn text, no date).
- SQL 093: Feed learns interests. Hidden topic tags per post (word list in `topic_words`), per-person interest scores that fade (14-day half-life) fed by likes, reposts, saves, replies and own posts. Inside each Feed page, posts matching your interests move up; freshness, popularity and a little luck mix in. feed_resurface leans towards interests. PostList now continues from the OLDEST post shown.
- Events already use category interests (rankForHome); word topics for events can follow.

## Update 156 (Page X in Detective, "What are you into?")
- SQL 092 now also lists Page X (27 pages). If 092 was already run: `insert into public.detective_pages (slug, label) values ('page-x', 'Page X') on conflict do nothing;` (nobody holds the badge yet, so nothing is lost).
- SQL 094: "What are you into?" picks live in Profile > Settings > Your feed only (the pop-up after sign-up is built but NOT mounted: the first take is a quick intro; interests and school go in the second half, the advanced setup in the profile). A pick is a steady boost of 4 points on top of what likes teach the Feed.

## Update 157 (like no longer jumps)
- Liking or taking back a like changes that one post in place (no list reload). Wording: "Liked" / "Like removed".
- SQL 095: the Feed's bit of luck stays the same for an hour, so a reload never reshuffles the page.
- "How each badge is earned" is now OWNER only and folded away; admins see only Event Creator requests when there are some.

## Update 158 (badges: names only)
- No screen tells anyone how a badge is earned or what it does: the owner-only "how each badge is earned" list and the "What it does" block in a badge's details are gone. Badge names, pictures and the owner's own description stay.
- DECISION (digital rewards / banners): banner pictures ship inside the app files for now (Cloudflare serves them free and cached; no Supabase Storage or egress). Price, stock and end date live in a tiny database row per banner, so they can be changed or closed without a new release. Secrecy of the files is traded for a free-tier-friendly system; move the files to storage when the project upgrades. Banners are made banner-shaped before they go in (animation stays whole).

## Update 159 (like your own post, quiet likes, Fuse side platforms)
- SQL 096: you can like your own post (points go to its pool, collected later). Re-run 095 (safe): the Feed ranking ignores the poster's own like.
- Likes show only the heart pop and a ring (no "Liked" message). Errors still show (for example "You need 2 points").
- Fuse: boards with left/right moving platforms now shrink slightly so the platforms stay on screen.

## Update 160 (animated banners)
- SQL 097: `banner_shop` (price, rarity, limit, start/end, on/off), `banner_owned`, `buy_banner`, `my_banners`, owner functions. All six banners are seeded switched OFF.
- Six HTML banners in `public/banners/` (Moonlit Jasmine, Ember Lily, Crimson Farewell, Burning Bouquet, Digit Galaxy, Ice Bloom). They load only when seen (iframe, sandboxed), never at app start. Reduced-motion users get a still card.
- Rewards: "Banners" shop (tap to preview, one plays at a time, Buy with points). Edit profile: owned banners to pick. Tapping any profile banner opens it alone, in front.
- Admin > Banners (owner): price, rarity, limit, dates, on/off. Ended banners leave the shop; owners keep theirs.

## Update 161 (banner fixes)
- Fixed: the tap layer of a plain-colour profile banner covered the whole page (Edit profile opened the banner). Now it only covers the banner.
- Banner shop: the card most in view plays by itself (one at a time); no tap needed.

## Update 162 (banner pictures)
- Each banner has a still picture (`public/banners/<slug>.jpg`, 18-56 KB). The shop shows only pictures (nothing heavy plays); tap a card to watch it move full size. Profile banners show the picture first, the animation plays over it.

## Update 163 (banners in Digital, voucher prices, vendor wording)
- Banner stills are the finished look. Banners moved into Rewards > Digital as a sliding row (swiping it no longer switches tabs). Profile and name now sit in front of the banner; banner height capped at 200px on wide screens.
- SQL 098: `item_price_naira`, `voucher_percent` on rewards. Discount vouchers show the item's real price crossed out, the price to pay the vendor, and "you are buying a voucher". Admin reward form has both fields for Discount voucher type; the old "Discount" is now called "Sale on the points price".
- Vendor terms: the 30-day line is about the ad only; added "tell the team before the item is sold".
- Admin > Vendors: find a student by nickname, name or email and tap to fill the email.

## Update 164 (delivery confirmation)
- SQL 099: vouchers get delivered / confirmed / not-received steps. Vendor: Check, Mark as used, Mark as delivered. Student: "Did you get your item?" Yes / No in My vouchers (a note at the top of My vouchers asks until answered). "No" goes to Admin > Vendors (owner). Vendors see per-reward counts: waiting, delivered, confirmed, reported.
- NOT done: a timed reminder days later (no push yet; the My vouchers note is the reminder), vendor screen redesign, popular posts for vendors.

## Update 165 (connections list and people search)
- SQL 100: `my_connections()` (private list of people you did things with), `search_people(q)` (nickname only, 2+ letters, max 20, connected first; never the owner, vendors, suspended accounts or emails), `profiles.search_hidden` (for a later "hide me from search" setting).
- Profile > Overview: "Connections" and "Find people" folds. Tapping a person opens their page full screen; back closes it.
- Later: hide-from-search setting, connections "web" picture.

## Update 166 (small fixes and checks)
- Your profile picture now shows in the top bar (it was only the first letter).
- SQL 101: "Hide me from people search" (Profile > Settings > Search). Event Creators' events go live at once (no approval queue).
- Admin > Banners: each banner shows its picture and opens full size to watch.
- Page X floating icon redrawn (glowing star, turning ring, sparkle).
- Flicker fixes for the billboard circle, avatars and the game gallery tiles (clip and layer fixes; if they still flicker on a phone, tell me which screen).
- `check_migrations.sql` now checks 091 to 101.

## Update 167 (vendor page redesign, banner picker, pinch zoom, search bar, two banners)
- Vendor screen redesigned: tabs Overview (greeting, needs-attention, numbers), Vouchers, My ads, Home (read-only feed), Help (Request a feature goes to Feedback as a feature request; the agreement).
- Edit profile: live banner preview (moving banners show their picture), banner picker is a row of picture tiles (colours, your banners, your own picture).
- Picture cropper: pinch to zoom with two fingers (mouse wheel on a computer), no slider.
- "Search people" bar now at the top of Profile (full-screen search).
- Page X icon back to the original orb.
- Snacktic team posts can carry up to 10 pictures (swipe album); students still 4.
- SQL 102: Phoenix Bloom and Christmas Window banners (switched off until set up in Admin > Banners).
- SQL 103 (re-creates `feed_settle`): points on a post nobody claims go to the Snacktic pool, they do not vanish. Needed because 079 was run after 084.
- Rule file: `docs/PLACEMENT.md`.

## Update 168 (points bank, mascot)
- SQL 104: `snacktic_bank`. Every spend (rewards, game retries and speed-ups, banners), reversal and negative admin adjustment lands in the Snacktic bank; refunds come back out. Old spending is counted once. Owner sees created / held / bank in Admin > Points analysis. Unclaimed post points still go to `snacktic_pool` and are added into the bank total.
- Mascot (big sizes): eyes follow your finger or mouse; tap it and it smiles, winks, or shows hearts.
- Tour: menu names fixed (Feed, not Billboards) and a new "Badges to collect" step with the late-night hint (9 to midnight).
- Link previews on the new domain: set `VITE_SITE_URL` = `https://snacktic.com` in Cloudflare Pages > Settings > Environment variables, then redeploy.

## Update 169 (Feed brain, SQL 105)
- The Feed learns from what people do: reading a post 4 seconds or more, opening it, scrolling past it fast, and a new "Not interested in this" option in the post's three-dot menu (hidden posts never return). One skip never counts; three skips of a topic you do not otherwise like lowers it for a week.
- New students: trending in each topic, plus posts from the people who invited them, people they invited, and their connections. Fades as their own taste builds.
- The mix of older posts has four sources: trending, people you know, what students with a similar taste liked, one rarely-seen topic.
- Page order is re-checked so one author or one topic does not run on. Posts many people hide lose rank. New posts with few views get a small lift.
- Admin > Feed brain (owner): this week's numbers, topics supply vs interest, most hidden posts, all dials, topic word editor + "Tag posts again".
- Loading posts shows grey placeholder cards.
- Not built yet (needs more students first): A/B tests, learned (machine-trained) ranking, embeddings. Plan: collect signals now, then train a small model when there are thousands of reads per day.

## Update 170 (vendor screen, event directions, tour vendor button)
- Vendors: Voucher check now has one box "Yes, I have delivered this item" + Save delivery (marks used and delivered in one go; the student is asked to confirm). Tip wording fixed.
- Vendors: new Events tab (see upcoming events and post their own, checked by the team first); Help tab has "What do you want to see?" (turn Home and Events on or off, kept on their phone); My ads has "Want your ad somewhere else?" request.
- Events: a small pin button on every event card opens directions in Google Maps.
- Tour: last step shows "I'm a vendor. Message the team" when Admin > Community links has a link named "Vendors" (a wa.me link). The message is pre-written.

## Update 171 (random event points, schools, gift card codes) - SQL 106 and 107
- Admin event form: "Pick the points for me, at random" (on for new events, range 1 to 10 by default, changeable). Untick it to type a number.
- Schools (106): Profile > Settings > "Your school" (only you see it). Places have a School setting in Admin > Places (owner also edits the list of schools there). Students see their school's places plus General Enugu places; no school or guests see general places only, and Discover > Places asks signed-in students to pick a school.
- Gift cards (107): reward type "Gift card" has a code pool. Owner pastes codes (one per line); every buyer gets one unique code shown as text with a Copy button (also in Profile > Activity). Stock follows the unused codes; empty pool = sold out. Works for every way of buying.
- Not done: nickname vs display name, notification/newsletter settings, connections web, Detective admin tool (rest of group E); coupon pools.

## Update 172 (picture cards for every share)
- One shared card maker (features/share/shareCard.ts): 1080 x 1350 picture with the kind (Event, Place, Shop, Post, Reward, Game), the picture, title, details and the Snacktic logo and name on every card.
- Used by: events, places, shops, feed posts, rewards (new Share button in the reward details), game scores. Phones that can send a picture share it directly. Computers and browsers that cannot show a preview with Download picture and Copy link (before, they silently shared text only).
- Gift card codes show as text with Copy in the reward details too (not a broken Open button).

## Update 173 (vendor page rebuilt, Calm mode)
- Bottom bar: Overview, Vouchers, My ads, Explore, Help. Vouchers shows a badge for items waiting or with problems.
- Overview leads with "Student at your door?" (type the code, check it), then four flat numbers with a detail line each, the best ad, one tip.
- My ads: segmented 7/30/90 days, flat ad rows, quieter "Want your ad somewhere else?" form.
- Explore: Home and Events in one place, following the choices in Help.

## Update 174 (add to calendar)
- Event details > When and where: Add to Google Calendar, and an .ics file for any other calendar (1 hour reminder). Also fixes the Feed brain admin tab type that broke the 173 build.

## Update 175 (badges F, search, news cards)
- SQL 108: badges Hundred (100 days in a row, 5 minutes each day; the team sees the winners to give a thank-you item), Squad (4 invited friends), Squad 100, Squad 1000, Gamer (30 games). Badge text never says how to earn.
- Checks run a few seconds after the app opens and every 15 minutes. Time in the app is counted only while the screen is visible.
- News stories now share as a picture card.
- Search: sitemap, structured data, canonical link and a plain summary shown only when JavaScript is off. No hidden text for bots.

## Update 176 (share cards like the feed, calendar on the card, give a badge)
- Share cards now look like the feed: app theme (light or dark, pure black), the person, the full words, the picture in its own shape (wide stays wide, tall stays tall, never cropped), the post being answered underneath, and a Snacktic tag. Same layout for events, places, shops, rewards, games and news.
- Event cards: a calendar button next to Going, Save, Directions and Share.
- SQL 109: give an earned badge to a friend by username; you lose it. Event Creator cannot be given.

## Update 177 (schedule, admin delete, slow admin points, watermark)
- SQL 110: scheduled posts for accounts the owner allows (clock button in the post window; many in a row; waiting list with Cancel; as you or as Snacktic). They go out when the first student opens the Feed after the time.
- The team can delete any post from its menu ("Delete (team)"); points given to it go back.
- Admin points above the normal most land at once up to that most, then the rest arrives over about 3 days. Taking it back within 3 minutes returns everything, and posts that end early return what had not arrived.
- Feed: older posts count a bit more (fresh dial 1.0 to 0.5, luck 0.7 to 1.0, only if still at the starting value).
- Share cards: Snacktic is printed into the picture itself (a faint mark across the middle and a clear one in the corner).
- Laptop banners: removed the 1500px cap inside the animated banners so they fill the strip.

## Update 178 (richer posts, admin tools, Planner badge, popular places)
- Posts: bold, five colours, align left/centre/right (also places a single picture), six colour frames for text posts, a live "How it will look", a picture counter, YouTube links show a play card. Style is stored inside the text, so old posts are unchanged. Single pictures now keep their own shape.
- SQL 111: team delete sends the points given to the post to the Snacktic account; "Boosting now" list with progress and time left; Planner badge (like N different posts; the owner sets N in Admin > Spread, default 3); place popularity (most used places first).
- Admin > Spread: find a post by ID, name or words; Set boost now confirms what was saved; every post shows its ID; "Copy post ID" in the post menu for the team.
- Billboards tab renamed Snacktic page. Schools list shows schools first, "None of these" last.
- Crash screen shows the error for the team; a stale file after an update now fixes itself once.
- Share card: only the corner tag remains in the picture.
- Composer no longer lets the page show through when the keyboard opens.

## Update 179
- Major announcements now pop up on the screen, wherever the person is (checked every 3 minutes and when they return), until they tap Got it. Replaces the slim bar.

## Update 180 (build fix, Activity tab)
Planner badge entry had no colour and broke the build; fixed. Analysis has a new Activity tab (SQL 112): who came in, who is around, who went quiet, where every point came from, every game played. Nicknames only.

## Update 181 (style your page, SQL 113)
Profile style: accent colour, name font, layout, card look, status line, pinned badge, page entrance. Stored in profiles.style (whitelisted by set_my_style). Style button in the header and a row in About. Others see it on a person's page. All free for now; selling styles for points is a later step.

## Update 182 (polls, SQL 114)
Polls for students and Snacktic: 2 to 4 options at the end of the post text after a [[poll]] line. One final vote each, results appear after voting (or for the author), nobody sees who voted what. Poll button in the composer toolbar.

## Update 183 (text like X)
Post text: tighter type, short text-only posts shown big, web addresses become short tappable links. Share cards show short posts big too.

## Update 184 (Style shop, SQL 115)
Rewards has a third tab, Style: colours (and your own colour), backgrounds, frames, decorations, layouts, effects and cosmetic badges, bought with points (spent points go to the Snacktic account). Admin > Style shop sets price, limit and on/off per item or per section. The free Style panel from 181 is gone; the Style button and the About row open the Style tab. Status line and pinned badge stay free.

## Update 185 (Style shop 2, SQL 116)
Style tab gains Avatars (8 drawn avatars that replace your photo; Back to my photo), Post looks (6 looks for how your posts appear to everyone) and Post colours (6 extra colour backgrounds for text posts, chosen in the composer). Same Admin > Style shop controls.
