import { supabase } from '../../services/database';
import { notifyPointsChanged } from '../points';

const KEY = 'snacktic.tourDone';

const OWNER_KEY = 'snacktic.tourDoneOwner';

/**
 * The list of finished tour parts lives on the phone, so it must be tied to whoever finished them. Without this, a new account
 * signing in on the same phone would collect the previous account's tour points.
 * - A visitor's list ('guest') waits for the first account that signs in, which may collect it.
 * - A list that belongs to another account, or that has no owner (saved before update 076), is cleared.
 * Never throws.
 */
export async function syncTourOwner(): Promise<void> {
  try {
    const uid = supabase ? ((await supabase.auth.getSession()).data.session?.user.id ?? null) : null;
    const owner = localStorage.getItem(OWNER_KEY);
    if (uid) {
      if (owner === uid) return;
      if (owner !== 'guest') localStorage.removeItem(KEY);
      localStorage.setItem(OWNER_KEY, uid);
    } else {
      if (owner !== 'guest') localStorage.removeItem(KEY);
      localStorage.setItem(OWNER_KEY, 'guest');
    }
  } catch {
    /* ignore */
  }
}

/** The tour parts this phone has finished. Kept so a visitor's points wait for them until they sign up. */
export function loadDone(): string[] {
  try {
    const list = JSON.parse(localStorage.getItem(KEY) ?? '[]');
    return Array.isArray(list) ? list.filter((s): s is string => typeof s === 'string') : [];
  } catch {
    return [];
  }
}

/** Returns true if this part was new. */
export function markDone(id: string): boolean {
  const list = loadDone();
  if (list.includes(id)) return false;
  try {
    localStorage.setItem(KEY, JSON.stringify([...list, id]));
  } catch {
    /* ignore */
  }
  return true;
}

export function clearDone(): void {
  try {
    localStorage.removeItem(KEY);
  } catch {
    /* ignore */
  }
}

/** Asks the database to pay for the finished parts. Each part pays once ever. Returns the points paid (0 if nothing new). Never throws. */
export async function claimTourSteps(steps: string[]): Promise<number> {
  if (!supabase || steps.length === 0) return 0;
  try {
    const { data, error } = await supabase.rpc('claim_tour_steps', { p_steps: steps });
    if (error) return 0;
    const points = Number(data ?? 0);
    if (points > 0) notifyPointsChanged();
    return points;
  } catch {
    return 0;
  }
}
