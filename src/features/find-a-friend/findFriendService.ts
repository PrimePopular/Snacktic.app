/**
 * Find Your Friend data access. Every rule (the code that changes, each pair once, the limits, how many Friend Points a scan pays)
 * is enforced by database functions in supabase/041_friend_points.sql. This file only asks the database to act.
 */
import { supabase } from '../../services/database';
import type { AwardRow, FindFriendOverview, FoundFriend, FpFlag, FpSummary, LeaderRow, LiveFindFriend, MyPass, RulesInput, StartEventInput } from './findFriend.types';

function client() {
  if (!supabase) throw new Error('The database is not connected yet.');
  return supabase;
}

/** Messages written in the database functions that are safe and useful to show as they are. */
const SHOWABLE = [
  'Sign in to join',
  'Your account is suspended',
  'There is no Find a Friend event right now',
  'Tap Join first',
  'That code is not part of this event',
  'That is your own code',
  'That code has already been scanned',
  'That student already found you',
  'That student cannot be found right now',
  'Sign in to see the leaderboard',
  'That event is over',
  'Owner only',
  'Choose an end time in the future',
  'This event has already ended',
  'Prizes were already paid',
  'Event not found',
  'Prizes must be',
  'Scan limit must be',
  'People per pass must be',
  'Choose lifetime or per challenge',
  'The flag amount',
  'The code can change every',
  'The ending soon notice',
  'Add a short reason',
  'Scan not found',
  'That scan paid no',
  'That scan was already reversed',
];

function failure(message: string): Error {
  console.error('[find-a-friend]', message);
  if (/could not find the function|schema cache/i.test(message)) return new Error('The app and the database are out of step. Deploy the newest app update and run every SQL file in order up to 042, then try again.');
  // The database says "event"; students are told "challenge".
  const friendly = message.replace(/\bevent\b/g, 'challenge').replace(/\bEvent\b/g, 'Challenge');
  return new Error(SHOWABLE.some((text) => message.includes(text)) ? friendly : 'Something went wrong. Please try again.');
}

interface LiveRow {
  id: string;
  name: string;
  ends_at: string;
  prize_first: number;
  prize_second: number;
  prize_third: number;
}

/** The live event, or null. The database only shows an event that is switched on and between its dates. */
export async function getLiveEvent(): Promise<LiveFindFriend | null> {
  // Only a challenge that is switched on and between its start and end counts. (Students never see others, but the owner's
  // account can read every challenge, so the time check has to be here too.)
  const now = new Date().toISOString();
  const { data, error } = await client()
    .from('campaigns')
    .select('id, name, ends_at, prize_first, prize_second, prize_third')
    .eq('kind', 'find_a_friend')
    .eq('active', true)
    .lte('starts_at', now)
    .gt('ends_at', now)
    .order('starts_at', { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) return null;
  const row = data as LiveRow;
  return {
    id: row.id,
    name: row.name,
    endsAt: row.ends_at,
    prizeFirst: row.prize_first,
    prizeSecond: row.prize_second,
    prizeThird: row.prize_third,
  };
}

/** This student's QR code right now (it changes every few minutes), or null if they have not joined yet. */
export async function getMyPass(eventId: string): Promise<MyPass | null> {
  const { data, error } = await client().rpc('get_my_friend_pass', { p_campaign: eventId });
  if (error) throw failure(error.message);
  const row = ((data ?? []) as { code: string; seconds_left: number }[])[0];
  return row ? { code: row.code, secondsLeft: Number(row.seconds_left) || 60 } : null;
}

/** The student's Friend Points for the live challenge, or null when there is no live challenge. */
export async function getFpSummary(): Promise<FpSummary | null> {
  const { data, error } = await client().rpc('my_fp_summary');
  if (error) {
    console.error('[find-a-friend] fp summary', error.message);
    return null;
  }
  const r = ((data ?? []) as { campaign_id: string; campaign_name: string; balance: number; earned: number; ends_at: string; ending_soon: boolean }[])[0];
  return r ? { campaignId: r.campaign_id, name: r.campaign_name, balance: Number(r.balance), earned: Number(r.earned), endsAt: r.ends_at, endingSoon: r.ending_soon } : null;
}

export async function joinEvent(): Promise<string> {
  const { data, error } = await client().rpc('join_find_a_friend');
  if (error) throw failure(error.message);
  return String(data);
}

export type ReferralOutcome = 'rewarded' | 'no_event' | 'invalid' | 'self' | 'pair_used' | 'scan_limit' | 'limit' | 'slow_down';

/** Who is inviting? Works before anyone has signed in. Also returns a ticket that stays good for 3 hours, so the scan survives sign-up. */
export async function getReferralInfo(code: string): Promise<{ name: string; ticket: string } | null> {
  const { data, error } = await client().rpc('referral_info', { p_code: code });
  if (error) {
    console.error('[find-a-friend] referral info', error.message);
    return null;
  }
  const row = ((data ?? []) as { referrer_name: string; event_live: boolean; ticket: string }[])[0];
  return row && row.event_live ? { name: row.referrer_name, ticket: row.ticket } : null;
}

/** After signing up or signing in: the person whose pass was scanned earns Friend Points. The database applies every rule. */
export async function claimReferral(code: string): Promise<{ points: number; name: string | null; result: ReferralOutcome }> {
  const { data, error } = await client().rpc('claim_referral', { p_code: code });
  if (error) throw failure(error.message);
  const row = ((data ?? []) as { awarded_points: number; referrer_nickname: string | null; result: ReferralOutcome }[])[0];
  if (!row) throw failure('That code could not be read');
  return { points: row.awarded_points, name: row.referrer_nickname, result: row.result };
}

export async function listMyFriends(): Promise<FoundFriend[]> {
  const { data, error } = await client().rpc('my_found_friends');
  if (error) throw failure(error.message);
  return ((data ?? []) as { friend_name: string; found_at: string; fp: number }[]).map((r) => ({ name: r.friend_name, foundAt: r.found_at, fp: Number(r.fp) || 0 }));
}

export async function getLeaderboard(eventId: string): Promise<LeaderRow[]> {
  const { data, error } = await client().rpc('find_friend_leaderboard', { p_campaign: eventId });
  if (error) throw failure(error.message);
  return ((data ?? []) as { place: number | string; player_name: string; found_count: number | string; fp_total: number | string }[]).map((r) => ({
    place: Number(r.place),
    name: r.player_name,
    found: Number(r.found_count),
    fp: Number(r.fp_total),
  }));
}

// ---- Owner only -----------------------------------------------------------

type Row = Record<string, unknown>;

export async function ownerOverview(): Promise<FindFriendOverview[]> {
  const { data, error } = await client().rpc('owner_find_friend_overview');
  if (error) throw failure(error.message);
  return ((data ?? []) as Row[]).map((r) => ({
    id: String(r.campaign_id),
    name: String(r.campaign_name),
    active: r.is_active === true,
    live: r.is_live === true,
    startsAt: String(r.starts_at),
    endsAt: String(r.ends_at),
    prizeFirst: Number(r.prize_first),
    prizeSecond: Number(r.prize_second),
    prizeThird: Number(r.prize_third),
    prizesPaid: r.prizes_paid === true,
    players: Number(r.players),
    scans: Number(r.scans),
    fpGiven: Number(r.fp_given),
    scanLimit: Number(r.scan_limit),
    scannedByLimit: Number(r.scanned_by_limit),
    scannedByScope: r.scanned_by_scope === 'challenge' ? 'challenge' : 'lifetime',
    flagFp: Number(r.flag_fp),
    codeMinutes: Number(r.code_minutes),
    endingSoonHours: Number(r.ending_soon_hours),
    autoPayPrizes: r.auto_pay_prizes !== false,
  }));
}

export async function ownerStartEvent(input: StartEventInput): Promise<void> {
  const { error } = await client().rpc('owner_start_find_a_friend', {
    p_name: input.name,
    p_first: input.prizeFirst,
    p_second: input.prizeSecond,
    p_third: input.prizeThird,
    p_ends_at: input.endsAt,
  });
  if (error) throw failure(error.message);
}

export async function ownerSetRules(id: string, r: RulesInput): Promise<void> {
  const { error } = await client().rpc('owner_set_find_friend_rules', {
    p_campaign: id,
    p_scan_limit: r.scanLimit,
    p_scanned_by: r.scannedByLimit,
    p_scope: r.scannedByScope,
    p_flag_fp: r.flagFp,
    p_code_minutes: r.codeMinutes,
    p_ending_soon_hours: r.endingSoonHours,
    p_auto_pay: r.autoPayPrizes,
  });
  if (error) throw failure(error.message);
}

export async function ownerListAwards(id: string, username: string): Promise<AwardRow[]> {
  const { data, error } = await client().rpc('owner_friend_awards', { p_campaign: id, p_username: username || null, p_limit: 40 });
  if (error) throw failure(error.message);
  return ((data ?? []) as Row[]).map((r) => ({ id: String(r.id), at: String(r.at), owner: String(r.owner_name), scanner: String(r.scanner_name), fp: Number(r.fp), reversed: r.reversed === true }));
}

export async function ownerReverseAward(awardId: string, reason: string): Promise<void> {
  const { error } = await client().rpc('owner_reverse_fp_award', { p_award: awardId, p_reason: reason });
  if (error) throw failure(error.message);
}

export async function ownerFpFlags(id: string): Promise<FpFlag[]> {
  const { data, error } = await client().rpc('owner_fp_flags', { p_campaign: id });
  if (error) throw failure(error.message);
  return ((data ?? []) as Row[]).map((r) => ({ username: String(r.username), fp: Number(r.fp) }));
}

export async function ownerSetActive(id: string, active: boolean): Promise<void> {
  const { error } = await client().rpc('owner_set_find_friend_active', { p_campaign: id, p_active: active });
  if (error) throw failure(error.message);
}

/** Pays first, second and third place once, in regular points. Returns how many students were paid. */
export async function ownerPayPrizes(id: string): Promise<number> {
  const { data, error } = await client().rpc('owner_pay_find_friend_prizes', { p_campaign: id });
  if (error) throw failure(error.message);
  return Number(data ?? 0);
}

/** Owner only: deletes a challenge, with its players and scans. */
export async function ownerDeleteEvent(id: string): Promise<void> {
  const { error } = await client().rpc('owner_delete_find_friend', { p_campaign: id });
  if (error) throw failure(error.message);
}
