import { supabase } from '../../services/database';

export interface SpecialBadge {
  id: string;
  slug: string;
  name: string;
  description: string;
  emoji: string;
  color: string;
  abilities: string[];
  grantsRole: 'admin' | 'editor' | null;
  serial: number;
  status: 'offered' | 'active';
  transferable: boolean;
  lockedUntil: string | null;
  limited: boolean;
  maxSupply: number | null;
  pendingTo: string | null;
  expiresAt: string | null;
}
export interface IncomingTransfer { id: string; badge: string; emoji: string; color: string; slug: string; serial: number; from: string }
export interface MySpecialBadges { badges: SpecialBadge[]; incoming: IncomingTransfer[] }

export interface BadgeType {
  id: string; slug: string; name: string; description: string; emoji: string; color: string; grantsRole: 'admin' | 'editor' | null;
  abilities: string[]; maxSupply: number | null; transferable: boolean; reclaimable: boolean; lockDays: number; requirementNote: string; active: boolean; held: number;
}
export interface BadgeHolder { id: string; typeId: string; badge: string; emoji: string; user: string; serial: number; status: string; since: string; lockedUntil: string | null; reclaimable: boolean; expiresAt: string | null }
export interface BadgeActivityRow { at: string; user: string | null; badge: string | null; ability: string; note: string }

/** What each ability lets a badge holder do, in plain words. Shown to the holder and to the owner. */
export const ABILITY_LABELS: Record<string, string> = {
  post_announcements: 'Post announcements',
  post_billboards: 'Post billboards',
  remote_play: 'Share a code to play Play Together from far away',
};
export const abilityLabel = (a: string) => ABILITY_LABELS[a] ?? a;

function client() {
  if (!supabase) throw new Error('The app is not connected to its database yet.');
  return supabase;
}
async function call<T>(name: string, args?: Record<string, unknown>): Promise<T> {
  const { data, error } = await client().rpc(name, args);
  if (error) throw new Error(error.message);
  return data as T;
}

export async function getMySpecialBadges(): Promise<MySpecialBadges> {
  if (!supabase) return { badges: [], incoming: [] };
  try {
    const out = await call<MySpecialBadges | null>('my_special_badges');
    return out ?? { badges: [], incoming: [] };
  } catch {
    // Until supabase/064 has been run there is nothing to show.
    return { badges: [], incoming: [] };
  }
}
export const claimSpecialBadge = (id: string) => call<void>('claim_special_badge', { p_id: id });
export const transferSpecialBadge = (id: string, username: string) => call<void>('transfer_special_badge', { p_id: id, p_username: username });
export const cancelBadgeTransfer = (id: string) => call<void>('cancel_badge_transfer', { p_member_badge: id });
export const respondBadgeTransfer = (id: string, accept: boolean) => call<void>('respond_badge_transfer', { p_id: id, p_accept: accept });

export const listBadgeTypes = () => call<BadgeType[]>('owner_badge_types');
export const listBadgeHolders = () => call<BadgeHolder[]>('owner_badge_holders');
export const listBadgeActivity = () => call<BadgeActivityRow[]>('owner_badge_activity', { p_limit: 100 });
export const grantBadge = (typeId: string, email: string) => call<string>('owner_grant_badge', { p_type: typeId, p_email: email });
export const reclaimBadge = (id: string) => call<void>('owner_reclaim_badge', { p_member_badge: id });
export const saveBadgeType = (t: Omit<BadgeType, 'id' | 'held'>) =>
  call<string>('owner_save_badge_type', {
    p_slug: t.slug, p_name: t.name, p_description: t.description, p_emoji: t.emoji, p_color: t.color, p_grants_role: t.grantsRole ?? '',
    p_abilities: t.abilities, p_max_supply: t.maxSupply, p_transferable: t.transferable, p_reclaimable: t.reclaimable, p_lock_days: t.lockDays,
    p_requirement_note: t.requirementNote, p_active: t.active,
  });

/** Fired after a badge is claimed or moved, so every badge list on screen reloads. */
export const BADGES_CHANGED = 'snacktic:badges-changed';
export const announceBadgesChanged = () => window.dispatchEvent(new Event(BADGES_CHANGED));

/** What a badge lets you do, in plain words (access it gives, then its abilities). */
export function perksOf(b: { grantsRole: 'admin' | 'editor' | null; abilities: string[] }): string[] {
  const list: string[] = [];
  if (b.grantsRole === 'admin') list.push('Open the admin area and help run Snacktic');
  if (b.grantsRole === 'editor') list.push('Post announcements, billboards and events');
  for (const a of b.abilities) {
    const text = abilityLabel(a);
    if (!list.includes(text)) list.push(text);
  }
  return list;
}
