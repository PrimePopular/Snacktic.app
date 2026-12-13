/** Remembers where the last tap landed, so a detail can grow out of the card that was tapped (see Modal and the router). */
export interface LastTap { x: number; y: number; at: number; el: Element | null }
let last: LastTap | null = null;

export function initLastTap(): void {
  if (typeof document === 'undefined') return;
  document.addEventListener('pointerdown', (e) => { last = { x: e.clientX, y: e.clientY, at: Date.now(), el: e.target as Element | null }; }, { capture: true, passive: true });
}

/** The last tap, if it happened within `ms` milliseconds. */
export function recentTap(ms = 900): LastTap | null {
  return last && Date.now() - last.at < ms ? last : null;
}
