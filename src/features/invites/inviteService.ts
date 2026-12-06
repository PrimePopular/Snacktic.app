/**
 * The regular invite link: a student shares their link, and when a brand-new person joins through it the student earns Crumb
 * Points. All rules (new accounts only, one inviter per person, the limit, the points) are enforced by supabase/045_invite_link.sql.
 */
import { supabase } from '../../services/database';
import { getShareLink } from '../share/shareLinkService';

function client() {
  if (!supabase) throw new Error('The database is not connected yet.');
  return supabase;
}

type Row = Record<string, unknown>;
const num = (v: unknown) => Number(v) || 0;

const SHOWABLE = ['Sign in first', 'Owner only', 'Points per joiner must be', 'The joiner limit must be', 'New account days must be'];

function failure(message: string): Error {
  console.error('[invites]', message);
  if (/could not find the function|schema cache/i.test(message)) return new Error('The app and the database are out of step. Deploy the newest app update and run every SQL file in order up to 045, then try again.');
  return new Error(SHOWABLE.some((t) => message.includes(t)) ? message : 'Something went wrong. Please try again.');
}

async function call(name: string, args?: Record<string, unknown>): Promise<unknown> {
  const { data, error } = await client().rpc(name, args);
  if (error) throw failure(error.message);
  return data;
}

/* ---------------------------- Remembering the link ---------------------------- */

const KEY = 'snacktic.inv';

export function rememberInvite(code: string): void {
  try { localStorage.setItem(KEY, code.trim().toLowerCase()); } catch { /* storage unavailable: the invite cannot be remembered */ }
}
export function pendingInvite(): string | null {
  try { return localStorage.getItem(KEY); } catch { return null; }
}
export function clearInvite(): void {
  try { localStorage.removeItem(KEY); } catch { /* fine */ }
}

/** The address to share. Uses the live website address the owner set (Admin, Share link), or this site's own. */
export async function inviteLink(code: string): Promise<string> {
  const base = ((await getShareLink()) || window.location.origin).replace(/\/+$/, '');
  return `${base}/#/i/${code}`;
}

/* --------------------------------- Students --------------------------------- */

export interface MyInvite {
  code: string;
  enabled: boolean;
  joined: number;
  cap: number;
}

export async function getMyInvite(): Promise<MyInvite> {
  const r = (await call('my_invite')) as Row;
  return { code: String(r.code ?? ''), enabled: r.enabled === true, joined: num(r.joined), cap: num(r.cap) };
}

/** The inviter's nickname for the landing page, or null. */
export async function getInviteName(code: string): Promise<string | null> {
  try {
    const name = await call('invite_info', { p_code: code });
    return typeof name === 'string' && name ? name : null;
  } catch {
    return null;
  }
}

export type InviteResult = 'rewarded' | 'invalid' | 'self' | 'already' | 'not_new' | 'limit' | 'off' | 'slow_down';

export async function claimInvite(code: string): Promise<InviteResult> {
  return String(await call('claim_invite', { p_code: code })) as InviteResult;
}

/* ----------------------------------- Owner ----------------------------------- */

export interface InviteSettings {
  enabled: boolean;
  points: number;
  cap: number;
  days: number;
}
export interface InviteOverview {
  settings: InviteSettings;
  joined: number;
  pointsPaid: number;
  top: { name: string; joined: number }[];
}

export async function ownerGetInvites(): Promise<InviteOverview> {
  const r = (await call('owner_get_invites')) as Row & { settings: Row; top: Row[] };
  return {
    settings: { enabled: r.settings.enabled === true, points: num(r.settings.points), cap: num(r.settings.joiner_cap), days: num(r.settings.new_account_days) },
    joined: num(r.joined),
    pointsPaid: num(r.points_paid),
    top: (r.top ?? []).map((t) => ({ name: String(t.name ?? ''), joined: num(t.joined) })),
  };
}

export async function ownerSetInvites(s: InviteSettings): Promise<void> {
  await call('owner_set_invites', { p_enabled: s.enabled, p_points: s.points, p_cap: s.cap, p_days: s.days });
}
