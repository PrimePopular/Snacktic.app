/** Events and places a student has tapped the heart on. Kept only on their own device. */
const KEY = 'snacktic.saved';

export type SavedKind = 'event' | 'place' | 'shop' | 'news';

const keyOf = (kind: SavedKind, id: string) => `${kind}:${id}`;

function read(): string[] {
  try {
    const raw = localStorage.getItem(KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter((v): v is string => typeof v === 'string') : [];
  } catch {
    return [];
  }
}

export function savedKeys(): Set<string> {
  return new Set(read());
}

export function isSaved(kind: SavedKind, id: string): boolean {
  return read().includes(keyOf(kind, id));
}

/** Flips the saved state and returns the new one. */
export function toggleSaved(kind: SavedKind, id: string): boolean {
  const all = read();
  const key = keyOf(kind, id);
  const next = all.includes(key) ? all.filter((k) => k !== key) : [...all, key];
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    /* storage unavailable: the heart works until the page closes */
  }
  return next.includes(key);
}

export const savedKey = keyOf;

/**
 * Stories rotate out of the live feed, so when one is hearted a copy is kept on the device. It then stays in Saved
 * for as long as the student keeps the heart, even after the story leaves the news list.
 */
const SNAP = 'snacktic.saved-news';

export function readSavedNews<T extends { id: string }>(): T[] {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(SNAP) ?? '[]');
    return Array.isArray(parsed) ? (parsed as T[]) : [];
  } catch {
    return [];
  }
}

export function rememberSavedNews<T extends { id: string }>(item: T, saved: boolean): void {
  try {
    const rest = readSavedNews<T>().filter((n) => n.id !== item.id);
    localStorage.setItem(SNAP, JSON.stringify(saved ? [item, ...rest].slice(0, 200) : rest));
  } catch {
    /* storage unavailable */
  }
}
