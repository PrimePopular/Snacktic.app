# Where Crumb Points come from, and what stops cheating

Every point goes in through a database function, never straight from the app. The history of points can only be added to, never edited, and the owner can reverse a bad transaction (the original stays, with a reversal record and the reason). A network that does far too many point actions is flagged and slowed (Admin, Security). Manual changes need a reason and are logged. (Update 037 / file 040.)

## Sources

| Source (history label) | What the server checks | What a cheater could still do |
| --- | --- | --- |
| Games (`game_award`) | Signed in, not suspended, rule is on, score between 0 and the game's highest believable score, duration inside the game's allowed window, result not older than 24 hours, daily limit per game. Daily challenges: the try must have been started on the server, used once, started less than 30 minutes ago, and the claimed time cannot be longer than the real time since it started. Milestones pay once per student, ever. | **Change the score the game sends**, up to the highest believable score. The server cannot see how the game was played. The damage is capped by the daily limit (Fuse: 60 a day) and, for milestones, by the one-time total (Fuse: 65). |
| Game speed bonus (`game_speed`) | The database keeps the best time and decides whether to pay. | Send an impossibly fast time. Limited by the game's rule. |
| Ads (`ad_view`, `campaign_award`) | The ad must be live, opened at least 2.5 seconds earlier and less than 30 minutes earlier. Paid once per student per ad. | Wait the 2.5 seconds without looking. Only once per ad. |
| Daily login (`daily_login`) | Once per day on the server. | None beyond one claim a day. |
| Treasure hunt (`treasure`) | The code is checked on the server. | Share a code with friends. Limited by what each code pays. |
| Sign up and invites (`signup_bonus`, `referral`, `find_a_friend`) | A person can be invited once ever. Each inviter has a daily and a lifetime limit set by the owner. | Make fake accounts. Limited by the invite limits and the network limits. |
| Gifts (`gift_sent`, `gift_received`) | Daily receiving limit, with the receiver locked so simultaneous gifts cannot pass it. | Move points between their own accounts, limited by the daily limit. |
| Owner changes (`admin_adjustment`, `reversal`) | Owner or admin only, a reason is required, logged with the person's name. | Not applicable. |

Spending (rewards, game retries, hints and extras, Page X, Friend Points store) is checked the same way: a signed-in, unsuspended student, enough balance, stock left, one purchase per Page X meter.

## The honest gap

A game that runs on the student's phone can be changed with browser tools, so the **score it reports cannot be fully trusted**. The server limits the damage (highest believable score, minimum and maximum time, daily limits, one-time milestones, the real-time check on daily tries) but cannot prove a score was earned.

Stronger options, if cheating shows up in the Points analysis:

1. **Per-minute ceiling.** Reject a score that is too high for the time it took. Needs one new column on the game rules.
2. **Replay check for the Daily Challenge.** Fuse's daily boards are the same for everyone, so the game can send the list of taps and the server can replay them and recompute the score. The strongest option, and the most work.
3. **Lower the daily limits** for a game that is being abused.

## Not re-checked on this pass

The invite, gift, treasure and Page X functions were read for this table only at the level of their header comments, so check them against their SQL files before relying on this page for a security review.
