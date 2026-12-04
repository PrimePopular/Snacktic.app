import { supabase } from '../../services/database';
import { notifyPointsChanged } from '../points';

const KEY = 'snacktic.tourDone';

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
