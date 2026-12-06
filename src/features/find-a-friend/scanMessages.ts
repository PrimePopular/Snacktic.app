import type { ReferralOutcome } from './findFriendService';

/** What a student is told after scanning a pass. The scanner earns nothing from a scan: the person scanned earns the points. */
export const SCAN_MESSAGES: Record<ReferralOutcome, string> = {
  rewarded: 'Done! You found them.',
  self: "That's your own pass. Show it to a friend instead!",
  pair_used: "You can't scan this person.",
  scan_limit: "You've reached your scan limit.",
  limit: "This pass can't be scanned any more.",
  invalid: "That code didn't work. Ask them to show their pass again.",
  no_event: 'There is no Find Your Friend challenge right now.',
  slow_down: 'Lots of people are using this network right now. Wait a moment and scan again.',
};
