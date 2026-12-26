/** What a person chose to see between posts on Home and in the Feed. Kept on this phone. */
export interface HomeMix { events: boolean; places: boolean; games: boolean }
const KEY = 'snacktic.homeMix';
const DEFAULT: HomeMix = { events: true, places: true, games: true };

export function readHomeMix(): HomeMix {
  try { return { ...DEFAULT, ...(JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<HomeMix>) }; } catch { return DEFAULT; }
}
export function writeHomeMix(mix: HomeMix): void {
  try { localStorage.setItem(KEY, JSON.stringify(mix)); } catch { /* private mode: it just will not be remembered */ }
}

const PICKED = 'snacktic.interestsPicked';
/** Category ids the person picked as interests. */
export function readPicked(): number[] {
  try { return (JSON.parse(localStorage.getItem(PICKED) ?? '[]') as number[]).filter((n) => Number.isInteger(n)); } catch { return []; }
}
export function writePicked(ids: number[]): void {
  try { localStorage.setItem(PICKED, JSON.stringify(ids)); } catch { /* see above */ }
}
