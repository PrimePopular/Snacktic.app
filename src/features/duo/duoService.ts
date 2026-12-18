/** Two-player matches. The server holds the board and checks every move. */
import { supabase } from '../../services/database';

export interface DuoMatch {
  id: string;
  code: string | null;
  status: 'waiting' | 'playing' | 'finished' | 'cancelled';
  /** 42 characters: 7 columns by 6 rows, top row first. "." empty, "1" host disc, "2" guest disc. */
  board: string;
  turn: 1 | 2;
  seat: 1 | 2;
  host: string | null;
  guest: string | null;
  winnerSeat: 1 | 2 | null;
  result: 'win' | 'draw' | 'forfeit' | null;
  myPoints: number;
  secondsSinceMove: number;
}

function client() {
  if (!supabase) throw new Error('The app is not connected to its database yet.');
  return supabase;
}

async function call(name: string, args: Record<string, unknown> = {}): Promise<DuoMatch> {
  const { data, error } = await client().rpc(name, args);
  if (error) throw new Error(error.message);
  return data as DuoMatch;
}

/** The address a phone camera opens: it joins the match straight away. */
/** Finds the 6-digit match code in what a Play Together QR says (our link), or null if it is something else. */
export function duoCodeFromQr(text: string): string | null {
  const m = /#\/duo\/join\/(\d{6})/.exec(text);
  return m ? m[1] : null;
}

export function duoJoinLink(code: string): string {
  return `${window.location.origin}${window.location.pathname}#/duo/join/${code}`;
}

/** The match this student is in right now (waiting for a friend, or live), if any. Empty until SQL 062 is run. */
export async function getMyActiveDuoMatch(): Promise<DuoMatch | null> {
  if (!supabase) return null;
  const { data, error } = await supabase.rpc('duo_my_active');
  if (error || !data) return null;
  return data as DuoMatch;
}

/** The games in Play Together. Add a game here and it appears in the lobby. */
export interface DuoGameInfo { id: string; name: string; blurb: string; emoji: string; art: string; ready: boolean }
export const DUO_GAMES: DuoGameInfo[] = [
  { id: 'crumb-four', name: 'Crumb Four', blurb: 'Line up four cookies before your friend does.', emoji: '🍪', art: 'linear-gradient(135deg, #f3b765, #c97d34)', ready: true },
  { id: 'soon-1', name: 'More games', blurb: 'New games to play together are on the way.', emoji: '✨', art: 'linear-gradient(135deg, #8a6bd8, #4b3a9b)', ready: false },
];

export const createDuoMatch = () => call('duo_create');
/** `via` is 'qr' when the code came from scanning a friend's QR, and 'code' when it was typed (typing needs the Playmate badge). */
export const joinDuoMatch = (code: string, via: 'qr' | 'code' = 'code') => call('duo_join', { p_code: code.trim(), p_via: via });
/** Can this person type a code to join? Only badge holders can; everyone else scans. */
export async function canUseCodes(): Promise<boolean> {
  const { data, error } = await client().rpc('can_use_codes');
  return !error && data === true;
}
export const getDuoMatch = (id: string) => call('duo_get', { p_id: id });
export const duoMove = (id: string, column: number) => call('duo_move', { p_id: id, p_col: column });
export const duoClaimTimeout = (id: string) => call('duo_claim_timeout', { p_id: id });
export async function cancelDuoMatch(id: string): Promise<void> {
  const { error } = await client().rpc('duo_cancel', { p_id: id });
  if (error) throw new Error(error.message);
}

export const DUO_SETTINGS = [
  { key: 'duo_points_play', label: 'Points both players get for a finished match', fallback: 2 },
  { key: 'duo_points_win', label: 'Extra points for the winner', fallback: 5 },
  { key: 'duo_daily_cap', label: 'Most paid matches per student per day', fallback: 6 },
  { key: 'duo_pair_daily', label: 'Matches between the same two students per day that still earn points', fallback: 3 },
] as const;

export async function getDuoSettings(): Promise<Record<string, number>> {
  const out: Record<string, number> = {};
  for (const s of DUO_SETTINGS) out[s.key] = s.fallback;
  if (!supabase) return out;
  const { data } = await supabase.from('app_settings').select('key, value').in('key', DUO_SETTINGS.map((s) => s.key));
  for (const r of (data ?? []) as { key: string; value: string }[]) {
    const n = Number(r.value);
    if (Number.isFinite(n)) out[r.key] = n;
  }
  return out;
}

export async function setDuoSetting(key: string, value: number): Promise<void> {
  const { error } = await client().from('app_settings').upsert({ key, value: String(Math.max(0, Math.round(value))) }, { onConflict: 'key' });
  if (error) throw new Error(error.message);
}
