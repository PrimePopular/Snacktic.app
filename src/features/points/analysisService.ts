import { supabase } from '../../services/database';

function client() {
  if (!supabase) throw new Error('The database is not connected yet.');
  return supabase;
}

type Row = Record<string, unknown>;
const num = (v: unknown) => Number(v ?? 0);

export interface Overview {
  students: number;
  new7d: number;
  active24h: number;
  active15m: number;
  plays24h: number;
  pointsEarned24h: number;
  pointsSpent24h: number;
  orders7d: number;
  friends7d: number;
}

export interface GameStat {
  gameId: string;
  mode: string;
  plays: number;
  players: number;
  playsToday: number;
  playersNow: number;
  avgScore: number;
  bestScore: number;
  pointsPaid: number;
}

export interface TopPlayer {
  gameId: string;
  username: string;
  plays: number;
  points: number;
}

export interface RewardStat {
  name: string;
  kind: string;
  redemptions: number;
  pointsSpent: number;
  students: number;
}

export interface FriendStat {
  campaign: string;
  invites: number;
  inviters: number;
  pointsPaid: number;
}

async function rows(fn: string, args?: Record<string, unknown>): Promise<Row[]> {
  const { data, error } = await client().rpc(fn, args);
  if (error) throw new Error(error.message);
  return (data ?? []) as Row[];
}

export async function getOverview(): Promise<Overview> {
  const r = (await rows('admin_overview'))[0] ?? {};
  return { students: num(r.students), new7d: num(r.new_7d), active24h: num(r.active_24h), active15m: num(r.active_15m), plays24h: num(r.plays_24h), pointsEarned24h: num(r.points_earned_24h), pointsSpent24h: num(r.points_spent_24h), orders7d: num(r.orders_7d), friends7d: num(r.friends_7d) };
}

export async function getGameStats(days: number): Promise<GameStat[]> {
  return (await rows('admin_game_analytics', { p_days: days })).map((r) => ({ gameId: String(r.game_id), mode: String(r.mode), plays: num(r.plays), players: num(r.players), playsToday: num(r.plays_today), playersNow: num(r.players_now), avgScore: num(r.avg_score), bestScore: num(r.best_score), pointsPaid: num(r.points_paid) }));
}

export async function getTopPlayers(days: number): Promise<TopPlayer[]> {
  return (await rows('admin_game_top_players', { p_days: days })).map((r) => ({ gameId: String(r.game_id), username: String(r.username), plays: num(r.plays), points: num(r.points) }));
}

export async function getRewardStats(days: number): Promise<RewardStat[]> {
  return (await rows('admin_reward_analytics', { p_days: days })).map((r) => ({ name: String(r.reward_name), kind: String(r.kind), redemptions: num(r.redemptions), pointsSpent: num(r.points_spent), students: num(r.students) }));
}

export async function getFriendStats(): Promise<FriendStat[]> {
  return (await rows('admin_friend_analytics')).map((r) => ({ campaign: String(r.campaign), invites: num(r.invites), inviters: num(r.inviters), pointsPaid: num(r.points_paid) }));
}

export interface StaffSummary {
  actorId: string | null;
  name: string;
  role: string;
  created: number;
  edited: number;
  deleted: number;
  lastAt: string | null;
}

export interface StaffAction {
  at: string;
  name: string;
  action: string;
  area: string;
  title: string;
}

/** Who has been posting and changing content: one row per admin, owner or editor. */
export async function getStaffSummary(days: number): Promise<StaffSummary[]> {
  return (await rows('owner_activity_summary', { p_days: days })).map((r) => ({ actorId: (r.actor_id as string | null) ?? null, name: String(r.actor_name), role: String(r.role ?? ''), created: num(r.created), edited: num(r.edited), deleted: num(r.deleted), lastAt: (r.last_at as string | null) ?? null }));
}

export async function getStaffActions(actorId: string | null, offset: number): Promise<StaffAction[]> {
  return (await rows('owner_activity_list', { p_actor: actorId, p_limit: 40, p_offset: offset })).map((r) => ({ at: String(r.at), name: String(r.actor_name), action: String(r.action), area: String(r.area), title: String(r.item_title) }));
}

/** Plain names for the content areas shown in the trail. */
export const areaLabels: Record<string, string> = {
  billboard_posts: 'Billboard post',
  announcements: 'Announcement',
  events: 'Event',
  places: 'Place',
  shops: 'Shop',
  ads: 'Ad',
  rewards: 'Reward',
  news_items: 'News story',
};

export interface FriendScan {
  at: string;
  referrer: string;
  scanner: string;
  outcome: string;
}

/** Plain words for what happened to each Find a Friend scan. */
export const scanOutcomeLabels: Record<string, string> = {
  rewarded: 'Rewarded',
  already_referred: 'Already invited before, no reward',
  self: 'Scanned their own code',
  limit: 'Inviter reached a limit, no reward',
  invalid: 'Code not recognised',
  no_event: 'No event running',
};

/** Every scan, including the ones that did not earn a reward. */
export async function getFriendScans(offset: number): Promise<FriendScan[]> {
  return (await rows('owner_friend_scan_log', { p_limit: 40, p_offset: offset })).map((r) => ({ at: String(r.at), referrer: String(r.referrer), scanner: String(r.scanner), outcome: String(r.outcome) }));
}

export interface PointsKind { kind: string; people: number; entries: number; earned: number; spent: number }
export interface PointMove { at: string; username: string; kind: string; amount: number }
export interface PlayEntry { at: string; username: string; gameId: string; mode: string; score: number; points: number }
export interface PersonActivity { username: string; joinedAt: string; lastAt: string | null; minutes: number; daysActive: number; plays: number }

/** Plain words for where points come from. Anything not listed shows its raw name. */
export const pointsKindLabels: Record<string, string> = {
  game_award: 'Game plays', campaign_award: 'Campaign', gift_sent: 'Gifts sent', gift_received: 'Gifts received', redemption: 'Rewards bought',
  admin_adjustment: 'Added or taken by the team', ad_view: 'Watching ads', game_retry: 'Game retry', game_purchase: 'Game items', game_speed: 'Game speed',
  treasure: 'Treasure', signup_bonus: 'Sign-up bonus', daily_login: 'Daily login', event_view: 'Opening events', tour: 'Tour', reversal: 'Reversal',
  referral: 'Find a Friend', gallery: 'Game gallery', duo: 'Duo', spread_give: 'Feed boost given', spread_claim: 'Feed boost received', spread_refund: 'Feed boost refund', banner_buy: 'Banner', style_buy: 'Style shop',
};

export async function getPointsBreakdown(hours: number): Promise<PointsKind[]> {
  return (await rows('admin_points_breakdown', { p_hours: hours })).map((r) => ({ kind: String(r.kind), people: num(r.people), entries: num(r.entries), earned: num(r.earned), spent: num(r.spent) }));
}
export async function getRecentPoints(hours: number, offset: number): Promise<PointMove[]> {
  return (await rows('admin_recent_points', { p_hours: hours, p_limit: 40, p_offset: offset })).map((r) => ({ at: String(r.at), username: String(r.username), kind: String(r.kind), amount: num(r.amount) }));
}
export async function getRecentPlays(offset: number): Promise<PlayEntry[]> {
  return (await rows('admin_recent_plays', { p_limit: 40, p_offset: offset })).map((r) => ({ at: String(r.at), username: String(r.username), gameId: String(r.game_id), mode: String(r.mode), score: num(r.score), points: num(r.points) }));
}
export async function getPeopleActivity(days: number): Promise<PersonActivity[]> {
  return (await rows('admin_people_activity', { p_days: days })).map((r) => ({ username: String(r.username), joinedAt: String(r.joined_at), lastAt: (r.last_at as string | null) ?? null, minutes: num(r.minutes), daysActive: num(r.days_active), plays: num(r.plays) }));
}
