# Snacktic design rules (read before building or changing ANY screen)

The owner has explained these many times. They are written here so they never have to be repeated.

## Every screen, every time
1. **Check dark mode.** Use only the project colour tokens (`--bg-page`, `--bg-surface`, `--bg-sunken`, `--border`, `--color-chocolate`, `--color-cream` ...). Never invent a token or use a fallback colour such as `var(--color-surface, #fff7ea)`. Take a dark screenshot of every new or changed page and read it before sending.
2. **Check light mode** too, and a phone-width screenshot (390px).
3. **Consistency across the whole app.** When one page gets a new look, the pages beside it must get it too in the same update (Home weather card, Rewards, Billboards and their posts, Discover, Games). A new look on one page makes the others look old.
4. **Not everything is a plain card.** Use hero banners, posters, tiles, lists and rows; a stack of identical bordered cards is the "dry" look the owner dislikes.
5. **Ads** belong in the normal ad slots on every browsing page (lists, Games, Gallery), never forgotten on a new page.
6. **Navigation:** Back goes one step back, never out of the whole section. Screens say what they are; no leftover labels from other modes (for example "2 players" inside Play the computer).
7. **Test the real flow**: open the game, press back, rejoin, refresh. Games HTML is cached by the service worker, so bump `VERSION` in `public/sw.js` whenever a game file changes.
8. Short, plain words. No long explanations on screens.

## Brand
- Colours: chocolate, orange, rose, pistachio, cream. Gold is only for the Crumb coin, nowhere else.
- Mascot: see `docs/mascot/` (character sheet, front pose, eyes, mouths, blank body, limbs). Personality: friendly, warm, playful, mischievous, smart, sometimes silly, always there.

## Known pages still looking "dry" (owner's list)
Home weather card, Rewards (claim area), Billboards and how posts appear, People section.

## Always-light cards in dark mode
A card with a fixed light background (tour bubble, admin welcome, banners) must not rely on the swapped palette: set `--color-chocolate`, `--color-cream`, `--color-cream-deep`, `--text-primary`, `--text-secondary`, `--border` on the card itself, or give it fixed colours. Otherwise buttons and text turn cream-on-cream in dark mode (this caused the repeated "Back not visible" bug). Screenshot dark mode of any such card before sending.
