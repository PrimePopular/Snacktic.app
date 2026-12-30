/** Badges people earn by doing things. Night Crawler also unlocks dark mode. */
import { supabase } from '../../services/database';

export type EarnedSlug = 'night-crawler' | 'amebo' | 'event-creator' | 'detective' | 'streak-100' | 'squad' | 'squad-100' | 'squad-1000' | 'gamer' | 'planner';
export interface EarnedBadge { slug: EarnedSlug; earnedAt: string; hidden: boolean }

export const EARNED_INFO: Record<EarnedSlug, { name: string; emoji: string; color: string; about: string; how: string; moment: string }> = {
  'night-crawler': { name: 'Night Crawler', emoji: '🌙', color: '#4b3fa8', about: 'For people who show up after dark. It also opens dark mode.', how: 'Open Snacktic between 9pm and midnight.', moment: 'You showed up after dark. Dark mode is now unlocked for you. Find it in Profile, Settings, Look and sound.' },
  amebo: { name: 'Amebo', emoji: '🤫', color: '#c0507a', about: 'For people who read everything.', how: 'Read every post of an Anonymous night.', moment: 'You read everything. Nothing gets past you. Shhh.' },
  detective: { name: 'Detective', emoji: '🕵️', color: '#2f6f8f', about: 'For people who leave no corner unchecked. Detectives can see every badge there is.', how: 'Open every page of Snacktic, secret ones too (admin pages do not count). Staying a couple of seconds on each. A new page makes everyone lose it until they find it.', moment: 'You found every corner of Snacktic. Now you can see every badge there is.' },
  'event-creator': { name: 'Event Creator', emoji: '🎟️', color: '#d08a1e', about: 'For people who keep the campus busy with events.', how: 'Get 100 events approved, then the team says yes.', moment: 'A hundred events and counting. You make things happen on campus.' },
  'streak-100': { name: 'Hundred', emoji: '🔥', color: '#d9480f', about: 'A rare one.', how: '', moment: 'A rare one, and it is yours. The team will be in touch with a little thank you.' },
  squad: { name: 'Squad', emoji: '🫂', color: '#2b8a6e', about: 'Not everyone has this one.', how: '', moment: 'Welcome to the Squad.' },
  'squad-100': { name: 'Squad 100', emoji: '🏟️', color: '#1c7ed6', about: 'Very few people have this.', how: '', moment: 'A crowd follows you.' },
  'squad-1000': { name: 'Squad 1000', emoji: '🌍', color: '#7048e8', about: 'Hardly anyone has this.', how: '', moment: 'A whole community follows you.' },
  planner: { name: 'Planner', emoji: '🗓️', color: '#0b7285', about: 'Thinks ahead.', how: '', moment: 'Take a look at where you write posts.' },
  gamer: { name: 'Gamer', emoji: '🎮', color: '#e8590c', about: 'Good game.', how: '', moment: 'You know your way around a game.' },
};

const DARK_KEY = 'snacktic.darkUnlocked';
export const BADGE_EVENT = 'snacktic:badge-earned';
export const DARK_EVENT = 'snacktic:dark-unlock';

export const darkUnlocked = (): boolean => { try { return localStorage.getItem(DARK_KEY) === '1'; } catch { return false; } };
export function setDarkUnlocked(on: boolean): void {
  try { if (on) localStorage.setItem(DARK_KEY, '1'); else localStorage.removeItem(DARK_KEY); } catch { /* private mode */ }
  window.dispatchEvent(new Event(DARK_EVENT));
}

async function rpc<T>(name: string, args?: Record<string, unknown>): Promise<T | null> {
  if (!supabase) return null;
  const { data, error } = await supabase.rpc(name, args);
  if (error) return null;
  return data as T;
}

/** Tells the app a badge was just earned, so the full-screen moment shows. */
const announce = (slug: EarnedSlug) => window.dispatchEvent(new CustomEvent<EarnedSlug>(BADGE_EVENT, { detail: slug }));

export async function earnNightCrawler(): Promise<boolean> {
  const got = await rpc<boolean>('earn_night_crawler');
  if (got) { setDarkUnlocked(true); announce('night-crawler'); }
  return !!got;
}
export async function earnAmebo(): Promise<boolean> { const got = await rpc<boolean>('earn_amebo'); if (got) announce('amebo'); return !!got; }
export async function earnEventCreator(): Promise<boolean> { const got = await rpc<boolean>('earn_event_creator'); if (got) announce('event-creator'); return !!got; }
export async function myEarnedBadges(): Promise<EarnedBadge[]> {
  const list = (await rpc<EarnedBadge[]>('my_earned_badges')) ?? [];
  setDarkUnlocked(list.some((b) => b.slug === 'night-crawler'));
  return list;
}
export async function setEarnedHidden(slug: EarnedSlug, hidden: boolean): Promise<void> {
  if (!supabase) return;
  const { error } = await supabase.rpc('set_earned_badge_hidden', { p_slug: slug, p_hidden: hidden });
  if (error) throw new Error(error.message);
}
export async function earnedBadgesOf(userId: string): Promise<EarnedSlug[]> { return (await rpc<EarnedSlug[]>('earned_badges_of', { p_user: userId })) ?? []; }

/** What anyone may see on a profile. Earned ones carry only a slug; the rest carry their own look. */
export interface PublicBadge { kind: 'earned' | 'special' | 'gallery'; ref: string; name?: string; emoji?: string; color?: string }
export async function publicBadgesOf(userId: string): Promise<PublicBadge[]> { return (await rpc<PublicBadge[]>('public_badges_of', { p_user: userId })) ?? []; }
export async function myBadgeHides(): Promise<string[]> { return (await rpc<string[]>('my_badge_hides')) ?? []; }
export async function setBadgeHidden(kind: PublicBadge['kind'], ref: string, hidden: boolean): Promise<void> {
  if (!supabase) return;
  const { error } = await supabase.rpc('set_badge_hidden', { p_kind: kind, p_ref: ref, p_hidden: hidden });
  if (error) throw new Error(error.message);
}
export interface CreatorRequest { userId: string; username: string; events: number; at: string }
export const eventCreatorRequests = async (): Promise<CreatorRequest[]> => (await rpc<CreatorRequest[]>('admin_event_creator_requests')) ?? [];
export async function decideEventCreator(userId: string, ok: boolean): Promise<void> {
  if (!supabase) return;
  const { error } = await supabase.rpc('admin_decide_event_creator', { p_user: userId, p_ok: ok });
  if (error) throw new Error(error.message);
}

export interface DetectiveStatus { found: number; total: number; held: boolean; newPage: boolean; slugs: string[] }
export const detectiveStatus = (): Promise<DetectiveStatus | null> => rpc<DetectiveStatus>('detective_status');
export async function detectiveVisit(slug: string): Promise<boolean> { const got = await rpc<boolean>('detective_visit', { p_slug: slug }); if (got) announce('detective'); return !!got; }
export interface ListedBadge { kind: 'special'; ref: string; name: string; emoji: string; color: string; have: boolean }
export const detectiveBadgeList = async (): Promise<ListedBadge[]> => (await rpc<ListedBadge[]>('detective_badge_list')) ?? [];

/** Checks every badge that is earned by doing things. Shows the full-screen moment for each new one. */
export async function earnChecks(): Promise<EarnedSlug[]> {
  const got = (await rpc<EarnedSlug[]>('earn_checks')) ?? [];
  got.forEach((g, i) => window.setTimeout(() => announce(g), i * 400));
  return got;
}
/** Adds a few seconds of use to today. Only whole, small steps are accepted. */
export async function recordUsage(seconds: number): Promise<void> { await rpc('record_usage', { p_seconds: Math.round(seconds) }); }
export interface StreakWinner { userId: string; username: string; at: string }
export const streakWinners = async (): Promise<StreakWinner[]> => (await rpc<StreakWinner[]>('team_streak_winners')) ?? [];
export async function giveBadge(recipient: string, slug: EarnedSlug): Promise<string> {
  if (!supabase) throw new Error('Not connected.');
  const { data, error } = await supabase.rpc('give_badge', { p_recipient: recipient, p_slug: slug });
  if (error) throw new Error(error.message);
  return String(data);
}
