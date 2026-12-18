# Snacktic Rewards Partnership (vendor accounts): owner's brief

Written from the owner's description (Dec 2026). Not built yet.

## The idea
Vendors supply products or discounts that students acquire with Crumb Points. In return Snacktic gives the vendor promotion
exposure through an agreed partnership package. The vendor pays no subscription to take part.

Example: a product worth 10,000 naira is offered to Snacktic students for 5,000. Snacktic lists the offer in Rewards. The student
spends the required Crumb Points to get a voucher. The student pays the agreed 5,000 **directly to the vendor**. The vendor hands
over the product, then confirms payment and redemption in their vendor account.

## Process
1. Vendor registers and accepts the partnership terms.
2. Vendor submits products, quantities, price and agreed discount. Snacktic turns each into a digital listing.
3. Students discover the offer and spend points to get a voucher in their Snacktic account.
4. The vendor is notified of each voucher.
5. The vendor verifies the voucher, receives the student's payment, hands over the product, and confirms payment and redemption.

## Decisions
- **No payments on the platform.** Students pay the vendor directly.
- **No chat system.** The conversation moves to WhatsApp (a button on the voucher that opens the other party's WhatsApp). The owner does not want a chat interface.

## Protection and accountability
- Every voucher has a unique ID.
- The vendor declares available quantity and must tell Snacktic when it runs out.
- Redemption is verified server side, never by a button that only changes appearance.
- The vendor agrees to the offer terms before taking part.
- Students can report vendors who refuse an agreed discount or fail to honour an offer. Confirmed misconduct can mean removal from the program, with compensation for affected students where appropriate.

## Related, later
- Snack shops (not started).
- Digital items are expected to be handled by this program.

## Questions to settle when we start
- Who creates a vendor account: owner invites by email (like Team roles) or vendors apply?
- Does the vendor see the student's name and phone for the WhatsApp link, or does the student choose to share it?
- What happens to the points if the vendor never honours a voucher (refund)?
- How long is a voucher valid?

## Owner's explanation (Dec 2026) — the agreed flow
- Deal: vendor keeps their goods and gives Snacktic students a big discount (e.g. 80%); in exchange Snacktic runs a 30-day ad for them. (Original barter idea dropped as too stressful.)
- Owner creates vendor accounts (no sign-up form, no approval step): admin picks a person and marks them a vendor. Vendor agrees to terms on first open (ambassadors too).
- Student claims a discount in the Rewards section -> a unique voucher is made -> app opens WhatsApp to the vendor with a prefilled message (item, discount, voucher code; picture link if possible).
- Vendor opens the vendor side, checks the voucher code (real, not already used, from the platform), marks it redeemed/settled. Stops duplicates and forwarded messages. No in-app chat yet: vendors live on WhatsApp.
- Vendor UI is different from students': no games/billboards etc. Own tour. Sees "My ads" analytics (views, taps, vouchers claimed/redeemed) for the ad linked to them (admin picks the vendor when creating an ad), real time. Their feed shows only what is currently most popular on the platform. They get update newsletters.
- Later: vendors post ads themselves, owner approves. Video ads: YouTube link first, own uploads later (see below).
- User profiles/algorithm: today interests live on each phone only; a server-side per-user profile is a separate later job.
