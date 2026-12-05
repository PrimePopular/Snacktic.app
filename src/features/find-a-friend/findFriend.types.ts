/** The Find Your Friend challenge that is on right now. */
export interface LiveFindFriend {
  id: string;
  name: string;
  endsAt: string;
  prizeFirst: number;
  prizeSecond: number;
  prizeThird: number;
}

/** A student's Friend Points for the live challenge. They are worth nothing once the challenge ends. */
export interface FpSummary {
  campaignId: string;
  name: string;
  balance: number;
  earned: number;
  endsAt: string;
  /** True inside the "ending soon" period the owner set. */
  endingSoon: boolean;
}

/** The student's QR code right now, and how many seconds until it changes. */
export interface MyPass {
  code: string;
  secondsLeft: number;
}

export interface FoundFriend {
  name: string;
  foundAt: string;
  fp: number;
}

export interface LeaderRow {
  place: number;
  name: string;
  found: number;
  fp: number;
}

/** One row of the owner's overview: a past or current challenge with its numbers and rules. */
export interface FindFriendOverview {
  id: string;
  name: string;
  active: boolean;
  live: boolean;
  startsAt: string;
  endsAt: string;
  prizeFirst: number;
  prizeSecond: number;
  prizeThird: number;
  prizesPaid: boolean;
  players: number;
  scans: number;
  fpGiven: number;
  scanLimit: number;
  scannedByLimit: number;
  scannedByScope: 'lifetime' | 'challenge';
  flagFp: number;
  codeMinutes: number;
  endingSoonHours: number;
  autoPayPrizes: boolean;
}

export interface StartEventInput {
  name: string;
  prizeFirst: number;
  prizeSecond: number;
  prizeThird: number;
  endsAt: string;
}

export interface RulesInput {
  scanLimit: number;
  scannedByLimit: number;
  scannedByScope: 'lifetime' | 'challenge';
  flagFp: number;
  codeMinutes: number;
  endingSoonHours: number;
  autoPayPrizes: boolean;
}

export interface AwardRow {
  id: string;
  at: string;
  owner: string;
  scanner: string;
  fp: number;
  reversed: boolean;
}

export interface FpFlag {
  username: string;
  fp: number;
}
