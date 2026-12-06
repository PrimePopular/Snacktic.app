# Rewards ecosystem plan (agreed with the owner, December 2026)

This is the working brief for the next big update. Where the original brief and the existing code disagree, the code and the owner's latest word win.
Built so far: Updates 036 to 042 in `ROADMAP.md` (small items, security, Find Your Friend, FP store, Page X, invite link). Still open: Stage 5 (see LATER.md).

## The pieces
| Area | Currency | Notes |
| --- | --- | --- |
| Regular Rewards | Crumb Points (renamed Snack Points, SP, at the very end) | Existing store. Never expires. |
| Find Your Friend (a challenge) | Friend Points (FP) | Earned when your QR is scanned. Spent only in the FP store. Expires the moment the challenge ends. |
| FP Rewards Store | FP | Separate, isolated, sponsored store for the length of the challenge. |
| Page X | Regular points | Surprise half-price market for regular users. |
| Bonus Rewards | Regular points | Built. New members only. They never see Page X. |
| Treasure Hunt | Regular points | Built. Paused. |

Find Your Friend and Treasure Hunt are "challenges". Campus parties and hangouts stay "events".

## Find Your Friend
- **The person whose QR is scanned earns FP** (this is how the code works today: `claim_referral` pays the referrer). The scanner earns nothing from it. A brand-new person gets the normal sign-up points.
- A new person can scan with a phone camera and then sign up. Nothing is paid until sign-up is finished. A camera scan alone never awards anything. Existing members use the in-app scanner.
- No share-link button in Find Your Friend. QR on screen only. The QR code is a secure random code that changes every 30 minutes (admin setting). A claim is accepted for the current code and the previous one.
- Limits (all admin settings): one person can scan 300 people per challenge. One person's QR can be scanned by 20 different people (may rise to 50); a setting chooses lifetime or per challenge, starting at lifetime. One scan per pair, ever, across all challenges: if A scans B, B can never scan A back and A can never scan B again. Self-scans are rejected. Flag any account that causes more than 900 FP (300 x 3) in a challenge.
- FP per scan: 1, 2 or 3 chosen by the server. About 68% / 30% / 2% for an average student, about 55% / 37% / 8% for a very active one. A 2 appears by the 4th award, and at least one 2 or better in every 10. A 3 needs a scanner on a different network address from earlier scanners. Odds are never shown. Refreshing or invalid scans cannot change odds.
- Top 3 prizes stay, paid in regular points, automatically when the challenge ends (admin can switch off automatic payment).
- FP have their own ledger. They expire when the challenge ends, with no grace. The app shows the end date or a countdown wherever FP appear, plus an "ending soon" notice (time set in admin).
- Found History for each student, and a full admin activity log of every scan (successful or rejected) with reversal (reason and admin name recorded). Nothing is deleted.
- Regular referral link (separate, never gives FP): the person who shared it earns 1 regular point (adjustable up to 3) per joiner, up to 500 joiners. Both set in admin.
- The old payout (Crumb Points to the code owner) stops; its history stays.

## FP Rewards Store
- Reached from Rewards while a challenge runs. Own entrance animation, then full screen, with the rest of the app hidden.
- Endless visual scroll (loop in slightly shuffled order; products are never duplicated in the database). No categories. Tap a card to expand. NEW tag for a day or two. SOLD OUT labels.
- Release control: products added during the week stay hidden until the admin presses Release, which sends one notification ("100 new products have launched"). Selected products can be released alone.
- Sponsorship slots: entrance and "Sponsored by", top banner, wide banners between rows, boxed slots, footer strip, colours. Each slot has an admin box. Snacktic sponsors by default (our branding and ads). An outside sponsor replaces every slot with its own content and no third-party ads appear. First version: images only (a video field and YouTube embed come later).
- Prices are set by the owner.

## Page X
- Invisible engagement meter per student, filled by logins on different days, events opened and read, games played, rewards opened and bought, and time on the platform (capped per day). Admin can see and set a test account's meter.
- When the meter is full a small floating icon appears. It never forces anything and is gone if the page is refreshed or the app is left. If missed it returns in a day or two. Only a purchase through Page X fully resets the meter. New members (still in their Bonus Rewards period) never see it.
- The market lists regular rewards the admin ticked "Available for Page X", each at half the regular price, rounded down (451 becomes 225). Not a discount; no stacking.
- Admin analytics and a test button that makes the icon appear for the admin's own account only (it changes no meter and gives no points).

## Security (first, because every feature adds a way to cheat)
Permissions review on a real database, server-side checks for every point source, safe concurrent transactions, security log, per-address rate limits that flag and slow scanning for 2 to 3 days (admin can lift; a whole campus network is never banned), unnatural-earning flags, reversals that may leave a negative balance, safe error messages. No minimum account age to earn FP. Supabase Pro (about $25 to $30 a month) for backups, paid by the owner.

## Order of work
0. Small items (Update 036, done). 1. Security foundation. 2. Find Your Friend. 3. FP Rewards Store. 4. Page X. 5. Later: Treasure Hunt upgrades, business accounts, verification, rename to Snack Points.

## Testing
All database rules are tested on a real PostgreSQL database before an update is called done (duplicate scans, limits, simultaneous claims, expiry, rounding, permissions). A real phone, Supabase's own gateway and crowd load need a live test by the owner.
