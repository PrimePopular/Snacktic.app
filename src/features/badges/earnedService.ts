/** Badges people earn by doing things. Night Crawler also unlocks dark mode. */
import { supabase } from '../../services/database';

export type EarnedSlug = 'night-crawler' | 'amebo' | 'event-creator';
export interface EarnedBadge { slug: EarnedSlug; earnedAt: string; hidden: boolean }

export const EARNED_INFO: Record<EarnedSlug, { name: string; emoji: string; how: string; moment: string }> = {
  'night-crawler': { name: 'Night Crawler', emoji: '🌙', how: 'Open Snacktic between 9pm and midnight.', moment: 'You showed up after dark. Dark mode is now unlocked for you. Find it in Profile, Settings, Look and sound.' },
  amebo: { name: 'Amebo', emoji: '🤫', how: 'Read every post of an Anonymous night.', moment: 'You read everything. Nothing gets past you. Shhh.' },
  'event-creator': { name: 'Event Creator', emoji: '🎟️', how: 'Get 100 of your events approved.', moment: 'A hundred events and counting. You make things happen on campus.' },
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
  if (list.some((b) => b.slug === 'night-crawler')) setDarkUnlocked(true);
  return list;
}
export async function setEarnedHidden(slug: EarnedSlug, hidden: boolean): Promise<void> {
  if (!supabase) return;
  const { error } = await supabase.rpc('set_earned_badge_hidden', { p_slug: slug, p_hidden: hidden });
  if (error) throw new Error(error.message);
}
export async function earnedBadgesOf(userId: string): Promise<EarnedSlug[]> { return (await rpc<EarnedSlug[]>('earned_badges_of', { p_user: userId })) ?? []; }
