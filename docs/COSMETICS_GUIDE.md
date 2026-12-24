# Cosmetics: how to make one

You write the cosmetic, send it to me, I upload it and wire it into the shop. A cosmetic only changes how a profile looks. It never touches points, games or rules.

## The five kinds
| kind | what it changes | fields you fill |
|---|---|---|
| banner | the picture or colours across the top of a profile | `background` (a CSS gradient or a url to an image), optional `animation` |
| frame | a ring or glow around the round avatar | `frameCss` |
| title | one short line under the name, like "Night owl" | `text` (24 letters at most) |
| theme | colours of the profile page | `vars` (CSS variables) |
| badge | a small icon next to the name | `icon` (emoji or small image path) |

## Steps
1. Copy `src/cosmetics/items/sunset-banner.ts` to a new file, for example `src/cosmetics/items/gold-frame.ts`.
2. Change `id` (letters, digits and dashes, never changed later), `kind`, `name`, `blurb`, `price`, and the field for that kind.
3. Open `src/cosmetics/index.ts`, import your item, add it to the `COSMETICS` list.
4. Send me the files. I add them to the next zip and wire the shop and profile.

## Rules
- Pictures: `.webp`, 100 KB or less, put them in `public/cosmetics/`.
- Animations must stop for people who turned on reduced motion (wrap in `@media (prefers-reduced-motion: no-preference)`).
- Text must stay readable on light and dark mode. Test both.
- Price 0 = not for sale (seasonal, a gift, or an unlock). Say how in `unlock`.
- Never use someone's logo, face or a real brand.

## What I will build next (not built yet)
The shop in Rewards, owning and equipping, showing equipped cosmetics on profiles, and an admin switch to turn each item on or off.
