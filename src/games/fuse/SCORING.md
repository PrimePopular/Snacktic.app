# Fuse: scoring

**Score.** Each pop pays 10 times its chain depth, a chain of n pops adds 5(n-1)^2, clearing a board adds 100 + 50 per star (+150 for a perfect clear) + 40 per move left over.

**Modes.** `classic` (levels, hearts, boosters; a run's score adds up across levels) and `daily` (the same boards for everyone, 50 moves and 90 seconds of thinking time for the whole run; this is the Daily Challenge).

**Believable limits.** Daily: a perfect robot player using all 50 moves scored about 19,600 on the first boards and about 16,000 on the version 11 boards, in roughly 70 seconds, so the highest believable score stays at 25,000 and the shortest believable round at 8 seconds. Classic: a long run, set at 300,000 and up to 2 hours.

**Points (set in Admin, Game points).** Daily pays 0.003 per score point from a target of 3,000, up to 60 a day. Classic pays once-ever milestones at 3,000 / 8,000 / 20,000 / 50,000 (5 / 10 / 20 / 30).

**Extras.** The game asks the app for +3 moves, a Bomb or a heart. The app shows an ad or takes Crumb Points (+3 moves 40, Bomb 30). The game never handles points itself.

**Classic total (update 072).** The Classic score is a running total across levels and sessions, kept in the game's save. `progress` and `finish` report that total. Replays and daily rounds never add to it.
