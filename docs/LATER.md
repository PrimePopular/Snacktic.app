# Later (noted, not built yet)

Things asked for that are queued. Tell me which to do next.

## From the latest feedback
- **Treasure Hunt extras.** Harder hunts over time (for example codes that unlock in order), and a Treasure Hunt category in the Rewards Store.
- **UI polish pass.** A round of visual improvements after the features settle.

## Planned next (the agreed plan is in docs/REWARDS_PLAN.md)
Security foundation, then the Find Your Friend challenge with Friend Points (FP), its sponsored FP rewards store, and Page X. Treasure Hunt upgrades and business accounts are paused.

## Still to do
- **Treasure Hunt extras.** Harder hunts over time (for example codes that unlock in order), and a Treasure Hunt category in the Rewards Store.
- **UI polish pass.** A round of visual improvements after the features settle.
- Advertiser accounts and campaign approval; premium ad placement (paid for better exposure, always labelled AD).
- News from Reddit and X (see NEWS_SOURCES.md); you said you will explain how you want News to work.
- Run the load test in `docs/LOAD_TEST.md` on a copy of the project and decide the Supabase plan from the result.
- Coupon and gift-card codes shown as text (today a coupon, voucher or gift card is delivered as a link, for example to a page with the code).

## Switched off on purpose
- **Billboard likes and comments** are built but disconnected (the team felt empty like counts were discouraging). To bring them back, set `BILLBOARD_SOCIAL_ENABLED` to `true` in `src/features/billboards/flags.ts` and deploy. Planned for when Snacktic reaches about 3,000 students.

## Interface overhaul
- A full redesign of the interface, with much less text (owner's request). Not started; do it as its own stage.

## Interface overhaul, next rounds
- Round 1 shipped in Update 043 (CSS only). Still to do once the owner's design research is in: Profile as grouped settings rows, lighter top bar, bottom bar style, Home layout, full-bleed feed cards, motion, real icon set, dark mode.

## Reminders from the owner
- **Passwords.** Check the Forgot password flow end to end (the email actually arrives, the link opens the app and lets the student choose a new password, Supabase email settings/SMTP). Also decide how the team helps a student who lost access to their email.
- **Advanced tour** (where to add events, saving events and news, anonymous nights, dark mode and other extras). The basic tour stays short.
- **Anonymous threads** (private link people share; replies only shown once at least 3 people answered).
- **Slow day/night colour change** for the dark mode "automatic" option (cosmetic).
- **Open-the-app reminder** about saved events and news.
- **Server-side hearts** for games (so tampering cannot restore a lost heart).
- **Viewer names** for anonymous posts (owner only; discuss privacy first).
- **Badge perks**: 100 badges = permanent discount on reward products; features for people with the most or rarest badges; "Medal of Honor" display.
- **Give / send a badge** to a friend, and **print a badge** (funny keepsake).
- **Activity badges** for games without an end (Crumbly, Crumb Quest, Cookie Wall Race, Fuse).
- **Play Together next**: daily challenges, treasure hunt with QR codes, Find a Friend tie-ins; optional same-place check (GPS) later. Web apps cannot read Wi-Fi or Bluetooth.
- **Mascot** integration once the files are sent.
- **Switch Play Together from polling to Supabase Realtime when on the Pro plan.** Free plan Realtime has hard caps (about 200 connections, 2 million messages a month) and needs a project setting turned on. Polling has no cap and costs only a little bandwidth (5 GB/month free).
- **Check Supabase usage weekly**: Organization, Usage (database size of 500 MB, bandwidth of 5 GB).
- **Billboard redesign**, **design this badge by hand** option, **limited edition games that shut down at the limit**, **upload a game file and it appears** (needs a "how to make a Snacktic game" guide).

## Added in 103
- Join-by-code only for people holding a certain badge (QR scan the default) — makes badges useful.
- Billboard view counts like Anonymous (unique viewers, optional admin boost) — needs SQL.
- Own animated mascot for loading (transparent animated WebP/WebM or Lottie); mascot intro screen; arm-pointing rig.

## Play Together: meet-up rule (owner's reasoning, 103)
Goal: make two-player games a reason to meet in person. By default a match can only be joined by scanning the host's QR in person (typed code hidden). Earning a certain badge unlocks "play with a code", i.e. long-distance play, as a reward. Needs: a badge flag "unlocks remote play" (admin sets it on a badge), `duo_can_use_code()` check in the join function (SQL), and a lobby/join screen that shows the code box only when unlocked. Note: a QR is only a link, so a friend could send a screenshot of it; to truly force presence the QR token can be made single-use and short-lived (already 10 min) and, if wanted, tied to a one-time scan from the host's screen.

## Owner's badge system plan (103 chat) — do before/with ambassador accounts
- Badges = abilities. Admin, Helper, Ambassador are badges (no separate ambassador account). Admin access follows the badge.
- Badges can be transferred (100-day lock before it can come back); some are reclaimable only by the owner (admin, helper, ambassador). Disclaimer on those.
- Capped counts per badge (e.g. 10 ambassador badges), server-enforced, shown as rarity. Confetti + rarity reveal when earned.
- Code-join in Play Together only for holders of a "remote play" badge; QR-only otherwise. Codes/QR last 3 minutes (done in 103, SQL 063).
- Vendors: separate account type, not a badge. Maybe ad analytics for vendors.
- Owner analytics: real views/opens for billboards, posts, events, games, rewards opened (not just bought).
- Page X revamp (icon), Find a Friend store look, Games tags copy (Play Together / Game gallery cards), anonymous night schedule control (check), news vanishing after save.

## From 104 chat
- Movie trailers section (YouTube embeds). Occasional full-width news card (only stories with a picture), 1-2 per feed.
- Badges: some capped/collectible, some not. Badges stack (abilities add up). Requirements hidden from users. Rarity shown on the badge page only (no confetti, no rarity pop-up). Badge activity log for admins/ambassadors.
- Playmate badge: play 20 different people in person (QR) -> unlocks typing/sharing codes (remote play).
- Helper badge: post announcements and billboards only (no rewards or other admin pages). Admin transfer: old holder loses access only after the new holder accepts.
- Video ads: first = YouTube link embed pasted by owner. Later = Cloudflare R2 uploads (10 GB free, no egress fee), 15 s / ~10 MB limit, owner approves. Not Supabase storage (1 GB).
- Server-side per-user interest profile (currently device-only).

## Next (owner's order): daily per-person behaviour summaries
Each phone sends one small summary a day (counts only); server keeps a profile per person (interests, time per section, reward types liked, notification response), downloadable monthly group report. Personalise feed/rewards/ads from it, plus average profile for new users and occasional random picks. Needs a line in Terms/Privacy that usage is collected, and the profile must be deleted with the account. Separate from "analysis" (what was clicked/viewed/played).

## First Clicker badge (owner's idea, 105 chat)
First person ever to open a given thing (event, place, post, reward, game...) earns the "First Clicker" badge, once per person. Perk: sees reward price cuts (e.g. 40 -> 35 points) first/alerted before others. Needs: first_clicks table (unique kind+id), one cheap insert per first open per device, ignore admins/same-device accounts, badge type with ability 'early_discounts', reward discount window. Hidden requirement; maybe a better name (Trailblazer, Early Bird, Pathfinder). Show details of any badge's perks when tapped. Do NOT show locked-code hint line to non-holders (removed).

## From the 107/108 chats
- Public record of badges / see who earned what; find people on the platform; "web of friends" (people you have interacted with) feeding the behaviour profile.
- "Earn more badges" could grow into the advanced store explanation; for now it explains and links to the Game gallery.
- Let some badges be shown publicly on a profile others can see (needs find-people first).

## Owner privacy (111 chat)
Other places that show usernames and might need `not hidden`: billboard likes/comments, Anonymous (pen names already), duo opponent names, rewards orders (emails). Master admin: front account with owner role; real account hidden. Owner badge idea: a one-of-one "Founder" badge (hidden from lists) — owner wants to hold badges too.

## Added in update 114 (owner ideas, December)
- **Holiday gift tree**: before Christmas/Easter/birthdays a person opens a "tree" (or egg basket) link; friends leave a wrapped gift (choose box shape, material, stripes, colour, ribbon) with a message, name optional/anonymous, opens only on the day. Notification a week before each holiday; sharing on status recruits people; maybe points/rewards as gifts. Keep it sweet and simple.
- **Gamer badge**: play 30 different games.
- **Streak badge (epic)**: 100 days in a row. Alerts admins (not admins' own); admin gives a free reward or picks from a list.
- **Inviter badges** (hidden, 3 tiers: bronze 100, silver 500, gold/platinum 1000 invites via QR) with bonus points (1000 / 5000 / 10000).
- **Very long games** (levels 1–500, revealed gradually) for points and ads.
- Billboard circle icon glitches (circle↔square) when scrolling past at the bottom of Home.
- Page X icon still weak.
- Early Bird for billboards: not tracked (cannot tell who "opened" one).

## Added in update 118 (owner ideas)
- **School**: choose/type your school on your profile → unlocks a School badge → unlocks searching for people (see their profile: badges, last game played, recent activity only if they allow, online status; no following). Later a feed per school (do not mix with the party rule). The "web of friends" builds on this.
- **Vendors see what's popular**: top events (most opened/liked), top games, top ads. Needs per-item open counts (count unique phones in `record_open`).
- **Mascot animation**: one running-toward-camera-with-cookie clip arrives from the owner (white background; remove it, e.g. colour-key/flood fill, or the owner uses a background remover).

## Added 24 Dec (owner's list)
- Load test: find how many people can use Snacktic at the same time before it slows or breaks (Supabase free tier and Cloudflare).
- Dark mode unlocked by using the app at night (an unlock, not on by default).
- Nickname and display name as two different things (username for finding you, display name for showing; email never shown).
- "Midnight" purple glow as a buyable pack in Rewards (the dark purple look from before update 135). Anonymous nights keeps its purple.
- Events: vertical card with a cropped preview, tap opens the whole event full screen with details that can be shown and hidden without scrolling. Admin event picture shape moves to 4:5 at the same time.
- Ads: never cropped. The advertiser's picture shows as uploaded, vertical or wide. Same card shape as posts, with an Ad label.
- A "you must be able to read it in light mode" pass on the feed once references are studied (screenshots saved in docs/reference/feed).

## Speed backlog (from the load tests, Dec 2026)
- One "app start" database function that returns badges, bonus, invite, anon status etc. in one call.
- Play Together with Supabase Realtime instead of asking every few seconds.
- Pictures through Cloudflare (cache or R2) so they stop using the Supabase data allowance.
- Run feed_settle on a schedule on the server.
- Re-run the k6 tests (docs/LOAD_TEST.md) and the HAR captures after each speed update; compare with docs/CAPACITY_ANALYSIS.md.

## Schools and Places (owner, 28 Dec)
- People pick their school in the second half of the profile (with interests; campus picker last).
- Places that belong to one campus show only to people who picked that school. With no school picked, campus places are hidden and Places shows general Enugu places only, with a prompt: "Pick your school for places near you" (and verify location).
- Data: a `schools` table, `profiles.school_id`, `places.school_id` (empty = general Enugu). Admin picks a school when adding a place.
- Same school filter can later apply to events, news and the feed.
