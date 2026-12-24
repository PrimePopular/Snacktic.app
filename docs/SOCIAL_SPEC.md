# Snacktic social plan (owner's spec, tidied)

Status: planned. Update 128 only adds placeholders (marked "Soon") on the Profile. Build these one at a time, each tested before the next.

## Not now
Direct messages, a classic comment section, video uploads, game cosmetics per game, game power-up purchases, NFT-style collectibles, large external integrations, global rankings.

## 1. Feed (replaces Billboards, behaves like Twitter)
- Text posts with optional pictures (compressed on the phone before upload; no video yet). Edit and delete your own. See your published posts.
- Views: counted per post. Shown to everyone unless the poster switches "show views" off. Views never give points.
- Like = "Contribute": a transfer of Crumb Points from the giver to the post, never new points. Regular users pick 1 to 10 per tap (their own default in Profile); admins any amount. You can undo within 3 minutes, then it is final. Everyone sees only the post's total ("generated"); nobody sees who gave.
- The creator can CLAIM a post's total once the post is 7 days old. Unclaimed points stay displayed but can no longer be claimed.
- Reply = a normal post that links to the original and shows a small preview of it. It has its own views, total, saves and reposts. The original shows its replies as a thread. No comment system.
- Repost: posts, events and games all get a Repost button. A repost shows on the reposter's profile (and may show in the feed) and keeps the link to the original and its creator.
- Save: private. Never shown to others.
- Posts expire after 60 to 90 days (decide). Deleting is by the creator. External share link: on hold.
- Campus: pick your campus in Profile. Feed favours your campus, falls back to everyone, and never labels where a post is from.

## 2. Profile (the centre of the app)
Username + display name (different things). Never show email. Picture, banner, theme, bio, chosen interests (the person decides what is visible). Sections: Posts, Reposts, Saved (private), Events they shared, Games (recent, personal bests, shared high scores), Badges (earned + cosmetic), Connections.
Cosmetics sold in Rewards for points: themes, backgrounds, frames, avatar decorations, colour schemes, effects, layouts, QR cards, titles, cosmetic badges (e.g. "I am rich" at 10,000). Seasonal ones too; people can switch any off and never lose what they bought. Digital gifts later (cards, animated greetings).
Search: usernames and display names, near matches, browse 20 at a time, open a profile. Campus shown only if chosen.

## 3. Events and games in the social side
- Saving an event occasionally pops up "Who would you go with?" with a Share button.
- Share cards (event name, image, organiser, date, place, short text, link) for sharing outside the app. Events stay clearly events, not posts or ads.
- Game results card: game, player, score, badge, date, link. A shared high score starts a local leaderboard for everyone who opens the link and plays. Personal progress matters more than global ranking.

## 4. Connections
Personal QR code. Scan, confirm, connected (no duplicates). Mutual, not a follower count; the app says "people you share a connection with". Later: shared event discovery, group challenges, meetups.

## 5. Home vs Discover
Home follows your chosen interests (e.g. "only events"), with a little of everything else mixed in. Default is everything. Discover shows everything on the platform in a fun, organised way.

## Decisions (owner, 23 Dec)
- Posts expire after 60 days.
- No points for views (for now). Views never give points.
- Admins contribute from their own balance (no new points are created), with no cap per tap. Regular users 1 to 10.
- The poster's "show views" switch applies to feed posts and to Anonymous posts.
- Image storage: compress on the phone, 1 GB free tier is enough for now.
- Views pay a SMALL amount of points (reverses the earlier "no view rewards"). Cap per post / per day by distinct viewers so alt accounts cannot farm it.
- Owner view boost on feed and Anonymous posts is allowed (temporary cold-start tool): off by default, owner-only, boosted views DO count towards the small view payout, and real vs boosted views are stored separately so the owner can always see real analytics. Add a setting to fade the boost out as real traffic grows.
- Why points instead of likes (owner's design): a like that costs points means something, creators earn from it, and the default of 2 keeps it cheap enough to give all the time. Points circulate between students instead of only flowing out of the owner's rewards.

## Still to do from earlier (do not forget)
Vendors: popular view, student report with screenshot when a vendor does not deliver, ad audience, vendor tour. Ambassadors: abilities still to be defined by the owner. School/campus field and people search. New badges (Gamer, 100-day streak, Inviter tiers). Holiday gift tree. Very long games. Movie trailers in News. Page X icon. Mascot animation. Interest names. Samsung Fuse check on a real phone.
