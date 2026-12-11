# How to build a game so Snacktic can drop it in

Give this page and `docs/game-starter/game-starter.html` to whoever (or whatever tool) builds the game. The longer rulebook is
`docs/ADDING_A_GAME.md`. This page is the short version, written so that a game built to it can be added in minutes.

## The idea
**One game = one HTML file** (plus a cover picture and a short scoring note). The game only has to do two things: be fun, and tell
Snacktic the score when a round ends. Snacktic handles points, accounts, daily limits, retries, anti-cheat, the Leave button and the
result screen. That is why the first games were hard to add: they did some of that themselves. This one must not.

## Build rules (the whole list)
1. **A single HTML file** with its CSS and JavaScript inside it. Small extra files (images, sounds) are allowed in a folder next to it.
   Total size under 5 MB. No build step needed to run it. No React needed.
2. **Start from `game-starter.html`.** Keep the parts marked `KEEP`. Replace only the demo game.
3. **Phone first, portrait:** works at 360 x 640 up. No scrolling while playing, no sideways overflow, no keyboard or hover needed.
4. **Touch:** the play area has `touch-action: none`. Never remove or rebuild the element under a finger while it is being dragged;
   update elements in place. Buttons at least 44 px.
5. **Nothing from the internet:** no libraries, fonts, images, ads, analytics or API calls loaded from other sites. Everything is in the folder.
   (It then also works offline.)
6. **No points, coins, shop, sign-in or leaderboard inside the game.** Show the score as a plain score only.
7. **One result per round.** When the round ends (win, lose or time up) call `finish(score, seconds)` exactly once. See the starter.
8. **Modes:** read `?mode=` from the address (for example `classic`, `daily`). The app picks the mode before the game opens, so the
   game starts straight into play. No mode menu of its own.
9. **Inside the app (`?embed=1`)**: hide your own title bar, Leave button and "play again" end screen. The app shows the result card.
10. **How to play:** a short plain-words screen the first time, and a way to open it again.
11. **Respect `prefers-reduced-motion`.** Sound must start only after a tap, never loud, with an off switch.
12. **Safe for students:** playful is welcome; no gambling, violence or insults.
13. **Saves** only under keys that start with the game id (`my-game-best`). Never touch other storage.
14. **Honest score:** a whole number that rises with skill. A longer or better round must not be able to give less than a short, poor one.

## What to hand over (a folder named with the game id, e.g. `catch-crumbs/`)
| File | What |
|---|---|
| `catch-crumbs.html` (+ small assets folder if needed) | The game. |
| `SCORING.md` | Copy `src/games/_template/SCORING.md` and fill it in: how the score works, the shortest and longest believable round (seconds), the highest believable score, the modes, and any weakness. |
| `cover.png` | Landscape, about 4:3, at least 800 px wide. |
| `info.txt` | Title, one-line summary, 2 or 3 plain sentences of how to play, estimated round time, and the modes (say which is the daily challenge). |

## What Snacktic does with it (about 10 minutes)
1. Copies the HTML into `public/games/`.
2. Adds a small wrapper (copy of the Crumbly one) and one line in `src/games/registry.ts`. It takes the empty slot 4 on the Games page.
3. You set the points rules in Admin, Games, from `SCORING.md`. You upload the cover in Admin, Game pictures.

## The contract in four lines (already in the starter)
```js
var EMBED = new URLSearchParams(location.search).get('embed') === '1';
var MODE  = new URLSearchParams(location.search).get('mode') || 'classic';
// when a round ends, once:
window.parent.postMessage({ source:'snacktic-game', game:'GAME_ID', type:'finish', score: 42, seconds: 38 }, location.origin);
// optional, to leave without a result:
window.parent.postMessage({ source:'snacktic-game', game:'GAME_ID', type:'exit' }, location.origin);
```

## Test before sending
- Open it with `?embed=1&mode=classic` on a real phone in portrait.
- Play a full round: exactly one `finish` message (open the browser console and log messages to check).
- Drag with a finger, fast and slow. Reload mid-round: nothing breaks. Turn sound off: still fine.

## Paste this to an AI or developer
> Build a mobile-first browser game as ONE self-contained HTML file, starting from the attached `game-starter.html` and keeping every
> part marked KEEP. Read `?embed=1` and `?mode=` from the address. When a round ends, call `finish(score, seconds)` once (a
> `postMessage` to the parent, as in the starter). No libraries, fonts, ads, analytics or network calls. Portrait 360x640 minimum,
> `touch-action: none` on the play area, buttons at least 44 px, respect `prefers-reduced-motion`, under 5 MB. No points, coins, shop,
> sign-in or leaderboard inside the game. Include a short how-to-play screen. The score must be a whole number that rewards skill.
> Also write `SCORING.md` (how the score works, shortest and longest believable round in seconds, highest believable score, modes) and
> a one-line summary. The game idea is: <describe your game here>.


## Additions from Fuse (update 071)

- **Progress message.** For a game whose score builds up over several levels, send `{source:'snacktic-game', game, type:'progress', score, seconds}` after each cleared level. If the student leaves mid-run, the app submits the last progress score as the result, so points are not lost. A game that has already sent `finish` does not need it.
- **Sound.** Inside the app, obey the app's own sound switch: sound is on only when `localStorage.getItem('snacktic.sound') === 'on'` (the switch is in Profile). If the game has its own sound button, write the same key.
- **Extras.** `request-reward` and `reward-result` messages, and the `hello` message that says which extras are on offer, are described in `src/games/fuse/SCORING.md`.
- **Lifetime totals (update 072).** If a Classic mode should stack up across sessions, keep the running total in the game's own save and report that total in `progress` and `finish`. The server only needs a `max_score` high enough for lifetime totals.
- **Level reporting (update 073).** For level-based games, the `progress` message should also carry `level`, `help` (`none`, `booster`, `ad`, `both`) and `fails`. The owner reads it under Admin -> Analysis -> Games -> Player analysis.
