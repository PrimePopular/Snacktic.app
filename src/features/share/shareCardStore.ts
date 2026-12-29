/** A tiny store so any share button can open the card preview without wiring it through every screen. */
export interface CardPreview { blob: Blob; title: string; text: string; link: string }
let current: CardPreview | null = null;
const listeners = new Set<() => void>();
export const showShareCardPreview = (p: CardPreview | null) => { current = p; listeners.forEach((l) => l()); };
export const getShareCardPreview = () => current;
export const subscribeShareCardPreview = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };
