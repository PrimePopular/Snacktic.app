# Adding a game to Snacktic: requirements for game developers

Read this first. It tells you what to build, where to put it, and what Snacktic does for you so you do not have to.

## 1. The one big rule: you build the fun, Snacktic does the rest

Snacktic already handles all of this. **Do not build any of it into your game:**

- **Crumb Points.** The game never awards, shows, adds or spends Crumb Points. It reports a score; Snacktic's server turns the score into points using rules the owner sets in the admin. The game has no currency of its own, no "+5 points" popups, no shop.
- **Accounts and sign-in.** The game never asks who the player is.
- **Daily Challenge limits and retries.** Snacktic decides who may play the Daily Challenge, how many tries they get, and whether a retry costs points or an ad.
- **Anti-cheat.** The server checks every result. Your job is only to report honestly.
- **Leave Game button, full-screen frame, pictures, sounds for the app.** Provided by Snacktic.

## 2. What the game must be

**Format.** One of two ways (pick the easier for you):

- **A. A self-contained web page (recommended for outside developers).** One HTML page with its CSS and JavaScript (a small folder of files is fine). No build tools needed on our side. It runs inside Snacktic in a full-screen frame.
- **B. A React module** that follows the `GameProps` contract in `src/games/game.types.ts`. Use this if you work inside the Snacktic code.

**Must-have checklist** (we test every game against this):

1. **Phone first.** Works from 360 by 640 pixels upward in portrait. Nothing runs off the screen sideways. No scrolling needed during play. No dependence on hover or a keyboard.
2. **Touch works properly.** Dragging and swiping must work with a finger. *Never rebuild or replace the element the finger is on while a drag is in progress* (this broke Crumb Quest's swiping once: the browser stops sending the rest of the swipe if the touched element is removed). Update elements in place instead. Use `touch-action: none` on the play area.
3. **Fast and light.** Aim for under 5 MB in total and a start in a few seconds on a weak connection. Keep 60 frames a second on a cheap phone. No huge images or videos.
4. **Works offline once loaded** if the game can (nothing the game needs may come from another website).
5. **No outside calls.** No network requests, no analytics, no ads, no trackers, no fonts or scripts loaded from other sites. Put everything in the game folder.
6. **A how-to-play screen** with plain words (and a way to see it again).
7. **Fair and honest.** The score must be the real score. No random "free" points.
8. **Report one result per round,** exactly once, when the round ends (win, lose or time up).
9. **Safe content.** Suitable for students. Playful teasing is welcome; no violence, gambling, real-money play, or insults aimed at real groups of people.
10. **Accessible.** Readable contrast, large tap targets (at least 44 pixels), and respect `prefers-reduced-motion` (turn big animations down).
11. **Saves only what it needs,** under keys that start with your game id (for example `catch-crumbs-best`). Never touch other keys.
12. **Original mechanics stay yours.** Do not add scoring systems your game does not naturally have. If the game has no score, tell us; we will agree how a result is reported (for example 1 for a win, 0 for a loss).

## 3. How the game reports a result

### If your game is a web page (way A)

Snacktic opens it as `/games/<your-id>.html?embed=1&mode=<mode>`. `mode` is the mode the player chose (for example `classic` or `daily`). When the round ends, send **one** message to the parent:

```js
window.parent.postMessage(
  { source: 'snacktic-game', game: 'catch-crumbs', type: 'finish', score: 42, seconds: 38 },
  location.origin
);
```

- `score`: the whole-number score the game calculated.
- `seconds`: how long the round took, in seconds.
- To go back to the Games page without a result, send `{ source: 'snacktic-game', type: 'exit' }`.
- When `embed=1` is in the address, hide anything that duplicates the app: no title bar, no Leave button, no points counter, no Play Again that bypasses the daily rules. Show your own end-of-round screen only if it adds something (the app also shows a result card).

A small wrapper file in `src/games/<your-id>/index.tsx` turns this message into the app's result. Copy `src/games/crumbly/index.tsx` and change the id, the modes and the page address. We can do this step for you.

### If your game is a React module (way B)

Follow `src/games/_template/index.tsx`. It receives `onFinish`, `onExit` and `start`, and calls `onFinish({ gameId, mode, score, durationMs, finishedAt })` once.

## 4. What you must hand over

Put these in a folder named after the game (lowercase, dashes, for example `catch-crumbs`):

| File | What it is |
|---|---|
| The game itself | The HTML page (and its files), or the React module. |
| `SCORING.md` | Copy `src/games/_template/SCORING.md` and fill it in: how the score works, the longest and shortest believable round, the highest believable score, the modes, and any known weakness. The owner uses this to set the points rules. |
| A cover picture | Landscape, about 4 by 3, at least 800 pixels wide. The owner uploads it in Admin, Game pictures. It shows on the Games page and in the app tour. |
| A one-line summary and instructions | One line for the card, and a few plain sentences for how to play. |
| A list of modes | For example `classic` and `daily`. Say which one is the Daily Challenge. |

## 5. What Snacktic does when it adds your game

1. Adds a line for it in `src/games/registry.ts` (id, slot, title, summary, instructions, estimated seconds, modes). One of the four permanent slots on the Games page is filled.
2. The owner opens **Admin, Games** and sets, for each mode, the points rules (points per score, the highest believable score, how long a round can last, the daily cap) from your `SCORING.md`.
3. The owner uploads the cover picture in **Admin, Game pictures**.
4. The server validates every result (the score limits, the time window, one Daily Challenge try, and the daily cap) before paying any points. Your game cannot change this.

## 6. Test it before you send it

- Open it at 360 by 640 on a real phone, in portrait.
- Swipe and tap with a real finger; try fast and slow swipes.
- Play a full round and check it reports exactly one result.
- Turn the phone's sound off and on; the game should still work.
- Test it inside the app: your game runs in a frame, so check that nothing is cut off and nothing is covered by the app's top bar.
- Reload mid-round: nothing should break.

## 7. Quick checklist to send with the game

- [ ] Works at 360 by 640 in portrait, no sideways scroll
- [ ] Finger drag and tap both work; no elements replaced under the finger
- [ ] No network calls, no ads, no trackers, everything local
- [ ] No Crumb Points, currency, shop or sign-in inside the game
- [ ] Sends exactly one `finish` message per round
- [ ] `SCORING.md` filled in
- [ ] Cover picture (4 by 3)
- [ ] Summary and how-to-play text
- [ ] Safe for students

...