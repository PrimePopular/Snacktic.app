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

## Open questions (owner to decide before building)
1. Showing view or point numbers that differ from the real ones would mislead students. The plan above uses real numbers; please keep it that way.
2. View-count milestone rewards can be farmed; if used, make them small and capped per day.
3. Admin contributions "any amount": say whether that is new points or comes from a pool.
4. Image storage on the free Supabase tier is 1 GB; with 60 to 90 day expiry and phone-side compression this is fine for now.
