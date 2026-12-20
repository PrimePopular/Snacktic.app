/**
 * What each student seems to like, kept ONLY on their own device (nothing is sent anywhere).
 * Each event category number collects a score when the student opens, filters by or contacts about
 * that kind of event. Old interest fades with a half-life of two weeks, so the feed follows
 * changing tastes. Owned by the Home developer.
 */
import { noteInterest } from '../behaviour/collector';
import { supabase } from '../../services/database';

const KEY = 'snacktic.interests';
export const HALF_LIFE_DAYS = 14;
const DAY_MS = 86_400_000;

interface Entry {
  score: number;
  at: number;
}
type Stored = Record<string, Entry>;

function read(): Stored {
  try {
    const raw = localStorage.getItem(KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : {};
    return parsed && typeof parsed === 'object' ? (parsed as Stored) : {};
  } catch {
    return {};
  }
}

function write(data: Stored) {
  try {
    localStorage.setItem(KEY, JSON.stringify(data));
  } catch {
    /* storage unavailable (private mode): the feed just stays unpersonalised */
  }
}

/** Score after fading. Exported so it can be tested. */
export function decayed(entry: Entry, now: number): number {
  const days = Math.max(0, (now - entry.at) / DAY_MS);
  return entry.score * Math.pow(0.5, days / HALF_LIFE_DAYS);
}

/** Adds interest in a category. Weights used: open details 2, tap a filter 1, tap a contact button 3. */
export function recordInterest(categoryId: number | null, weight: number, now: number = Date.now()): void {
  if (categoryId === null) return;
  noteInterest(`cat:${categoryId}`);
  const data = read();
  const key = String(categoryId);
  const previous = data[key] ? decayed(data[key], now) : 0;
  data[key] = { score: previous + weight, at: now };
  write(data);
}

/** A starting point for someone with no interests on this phone yet: their own server profile, or the average of everyone. */
let seed: Map<number, number> | null = null;

function categoriesFrom(map: Record<string, number> | undefined): Map<number, number> {
  const out = new Map<number, number>();
  for (const [key, value] of Object.entries(map ?? {})) {
    const id = Number(key.startsWith('cat:') ? key.slice(4) : NaN);
    if (Number.isFinite(id) && value > 0) out.set(id, value);
  }
  return out;
}

/**
 * Fetches the starting point once per visit (signed-in people only; guests keep the plain order). A new phone or a new account
 * then gets a feed that already leans towards what this person, or people in general, like. It never blocks the feed.
 */
export async function loadInterestSeed(): Promise<void> {
  if (!supabase || seed) return;
  try {
    const { data: auth } = await supabase.auth.getSession();
    if (!auth.session) return; // guests keep the plain order
    const mine = await supabase.rpc('my_behaviour_profile');
    const own = categoriesFrom((mine.data as { interests?: Record<string, number> } | null)?.interests);
    if (own.size > 0) { seed = own; return; }
    const avg = await supabase.rpc('behaviour_average');
    const names = ((avg.data as { interests?: string[] } | null)?.interests ?? []);
    const weights = [3, 2.5, 2, 1.5, 1].map((w) => w * 0.3); // gentle: the feed still shows variety
    const out = new Map<number, number>();
    names.forEach((name, i) => {
      const id = Number(name.startsWith('cat:') ? name.slice(4) : NaN);
      if (Number.isFinite(id)) out.set(id, weights[i] ?? 0.3);
    });
    seed = out.size > 0 ? out : null;
  } catch {
    /* no profile yet: the plain order is fine */
  }
}

/** Current (faded) interest per category number. Falls back to the server starting point until this phone has learned something. */
export function getAffinities(now: number = Date.now()): Map<number, number> {
  const out = new Map<number, number>();
  for (const [key, entry] of Object.entries(read())) {
    const id = Number(key);
    const value = decayed(entry, now);
    if (Number.isFinite(id) && value > 0.01) out.set(id, value);
  }
  let total = 0;
  for (const v of out.values()) total += v;
  return total < 1 && seed && seed.size > 0 ? new Map(seed) : out;
}

/** True once this phone has learned something about the person's own taste. */
export function hasOwnInterests(now: number = Date.now()): boolean {
  let total = 0;
  for (const entry of Object.values(read())) total += decayed(entry, now);
  return total >= 1;
}
