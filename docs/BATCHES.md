# Work in batches (re-evaluated 26 Dec, after reading ROADMAP, LATER and SOCIAL_SPEC)

Done: 138-144 (feed, speed, event Going tab, Home mix, Discover events).

## Batch 1: Discover, finished (next)
- Discover is "everything about Snacktic": events, places, shops, announcements, news, and later games, movies and trailers. Pick your interests there and the order follows.
- Places, Shops, Announcements, News get the big-card look. Filter sits beside the search glass.
- Event card height follows the picture (wide picture = wide card, tall = tall, within limits), always one per row top to bottom. Admin event picture form takes any shape.
- Saving an event shows a message ("Saved. Only you can see it"). The Going list on a profile is big cards, not small ones.
- Announcements: show in the Feed and Home, top priority first, and follow the person until they have seen it.

## Batch 2: Feed content
- Admin tool to delete or hide old Billboard posts; the ones left show as normal Feed posts (likes, points).
- Ads between posts (owner's ads, never cropped, "Ad" label). Why no ad yet: ads are only in Discover and Anonymous nights today.
- Repost an event on your profile (Going is the repost), save an event (private), repost and save posts. Saved stays private; repost and going are public.
- Game gallery square flicker.

## Batch 3: Connections (no friend list)
- You are connected to someone when you do something together: play Play Together, or one of you shares an event and the other taps Going from that link. No "add friend" button.
- Connections show on profiles and decide "friends going" on events.
- Share card redesign (send a screenshot of the one you saw).
- Event creator, Anonymous nights timer.

## Batch 4: Badges
- Night Crawler: open the app between 9pm and midnight, a full-screen "You earned it" appears, and dark mode unlocks (locked until then).
- Check what exists: badge types, caps, passing on, claim (SQL 064) are built; Ambassador and Admin are badges. Not built: Night badge, Midnight pack, Ambassador abilities.

## Batch 5: Campus (optional, never forced)
- Pick your university on your profile (School badge, people search).
- A campus bar: what students do (tasks, invites, new members) fills it. When full, that campus unlocks something: treasure hunt, admin scan, other events for that campus only.
- Everything else works without choosing a campus.

## Batch 6: Profile and names
Username vs display name, share profile only, profile badges, share high score, search and QR.

## Batch 7: Home and first visit
Sign-up banner polish, mascot reminding about the tour, one "app start" call, movies and trailers as big cards.

## Batch 8: Speed and server
Realtime for Play Together, pictures through Cloudflare, feed_settle on a schedule, re-run the HAR and load tests.

## Batch 9: Money side
Cosmetics shop, view payouts, vendors, owner launch budget.
