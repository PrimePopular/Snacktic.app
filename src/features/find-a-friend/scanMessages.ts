import type { ReferralOutcome } from './findFriendService';

/** What a student is told after scanning a pass. The scanner earns nothing from a scan: the person scanned earns the points. */
export const SCAN_MESSAGES: Record<ReferralOutcome, string> = {
  rewarded: 'Done! They have earned Friend Points for being found.',
  self: "That's your own pass. Show it to a friend instead!",
  pair_used: 'You two have already scanned each other. Each pair can only scan once.',
  scan_limit: "You've reached the most scans allowed in this challenge.",
  limit: 'That player has been scanned by as many people as is allowed.',
  invalid: "That code has run out or isn't part of this challenge. Ask them to show their pass again.",
  no_event: 'There is no Find Your Friend challenge right now.',
  slow_down: 'Lots of people are using this network right now. Wait a moment and scan again.',
};
