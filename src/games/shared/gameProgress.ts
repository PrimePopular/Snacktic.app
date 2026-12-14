/**
 * Keeps a student's game progress safe. Games save their progress in this phone's storage; this copies it to the
 * database (and back), so it survives clearing the browser, a new phone, or the phone tidying old data.
 * Only keys that belong to the game are copied, and never the daily-challenge state (the server handles that).
 * Each phone copy is tagged with the account it belongs to, so progress never carries over from one account to another.
 */
import { supabase } from '../../services/database';

export interface ProgressSpec {
  gameId: string;
  /** Only storage keys starting with one of these belong to the game. */
  prefixes: string[];
  /** Keys that are never copied. */
  exclude?: string[];
}

const markerKey = (gameId: string) => `snacktic.progressAt.${gameId}`;

function ownKeys(spec: ProgressSpec): string[] {
  const keys: string[] = [];
  for (let i = 0; i < localStorage.length; i++) {
    const key = localStorage.key(i);
    if (key && spec.prefixes.some((p) => key.startsWith(p)) && !(spec.exclude ?? []).includes(key)) keys.push(key);
  }
  return keys;
}

/** Who this phone's saved game belongs to: a user id, or 'guest' for play before signing in. Missing = saved before update 075, owner unknown. */
const ownerKey = (gameId: string) => `snacktic.progressOwner.${gameId}`;
const GUEST = 'guest';

async function currentUserId(): Promise<string | null> {
  if (!supabase) return null;
  const { data } = await supabase.auth.getSession();
  return data.session?.user.id ?? null;
}

function readOwner(gameId: string): string | null {
  try {
    return localStorage.getItem(ownerKey(gameId));
  } catch {
    return null;
  }
}

/** Remove this game's saved progress from this phone (never touches the database). */
function wipeLocal(spec: ProgressSpec): void {
  for (const key of ownKeys(spec)) localStorage.removeItem(key);
  localStorage.removeItem(markerKey(spec.gameId));
}

/**
 * Before the game opens: make sure the progress on this phone belongs to whoever is signed in.
 * - Someone else's progress (or progress of unknown owner) is removed, so one account never sees or inherits another's levels.
 * - Then the account's own saved copy is brought back from the database if it is newer than this phone's.
 * - Play before signing in is kept as 'guest' progress, and the first account with nothing saved yet can adopt it.
 * Never throws.
 */
export async function restoreProgress(spec: ProgressSpec): Promise<void> {
  try {
    if (!supabase) return;
    const uid = await currentUserId();
    const owner = readOwner(spec.gameId);
    if (!uid) {
      // Signed out: a signed-in student's progress must not show to the next person on this phone.
      if (owner !== GUEST && (owner !== null || ownKeys(spec).length > 0)) wipeLocal(spec);
      localStorage.setItem(ownerKey(spec.gameId), GUEST);
      return;
    }
    const { data, error } = await supabase.from('game_progress').select('data, updated_at').eq('game_id', spec.gameId).maybeSingle();
    if (error) {
      // Cannot tell what the account has saved. Keep this phone's copy only if it is already this account's.
      if (owner !== uid) wipeLocal(spec);
      return;
    }
    if (owner !== uid) {
      // Only 'guest' progress may be adopted, and only when the account has nothing saved yet.
      if (!(owner === GUEST && !data)) wipeLocal(spec);
      localStorage.setItem(ownerKey(spec.gameId), uid);
    }
    if (!data) return;
    const saved = Date.parse((data as { updated_at: string }).updated_at);
    const local = Number(localStorage.getItem(markerKey(spec.gameId)) ?? 0);
    if (!(saved > local)) return;
    const values = (data as { data: Record<string, string> }).data;
    for (const [key, value] of Object.entries(values)) {
      if (typeof value === 'string' && spec.prefixes.some((p) => key.startsWith(p)) && !(spec.exclude ?? []).includes(key)) localStorage.setItem(key, value);
    }
    localStorage.setItem(markerKey(spec.gameId), String(saved));
  } catch (error) {
    console.error('[games] restore progress', error);
  }
}

/** Copy this phone's progress to the database, but only if it belongs to the signed-in student. Never throws. */
export async function saveProgress(spec: ProgressSpec): Promise<void> {
  try {
    if (!supabase) return;
    const uid = await currentUserId();
    if (!uid || readOwner(spec.gameId) !== uid) return;
    const values: Record<string, string> = {};
    for (const key of ownKeys(spec)) {
      const value = localStorage.getItem(key);
      if (value !== null) values[key] = value;
    }
    if (Object.keys(values).length === 0) return;
    const { error } = await supabase.rpc('save_game_progress', { p_game_id: spec.gameId, p_data: values });
    if (error) throw new Error(error.message);
    // Remember the SERVER's save time, not this phone's clock. A phone clock that runs a little slow used to make the older
    // saved copy look newer on the next visit, and it would put back hearts the player had just lost.
    const { data: row } = await supabase.from('game_progress').select('updated_at').eq('game_id', spec.gameId).maybeSingle();
    const stamp = row ? Date.parse((row as { updated_at: string }).updated_at) : NaN;
    localStorage.setItem(markerKey(spec.gameId), String(Number.isFinite(stamp) ? stamp : Date.now() + 120_000));
  } catch (error) {
    console.error('[games] save progress', error);
  }
}
