/**
 * The "new look": a polish layer on top of the normal design (softer depth, tidier spacing, gentle motion).
 * The sticker look (pop) is the default. People can switch to the softer look or the classic one in Profile > Appearance; saved on this device only.
 * All of the new rules in styles/polish.css only apply while <html data-look="polish"> is set, so classic stays exactly as it was.
 */
export type Look = 'pop' | 'polish' | 'classic';
const KEY = 'snacktic.look';

export function getLook(): Look {
  try {
    const v = localStorage.getItem(KEY);
    return v === 'classic' || v === 'polish' ? v : 'pop';
  } catch {
    return 'pop';
  }
}

export function applyLook(look: Look = getLook()): void {
  document.documentElement.dataset.look = look;
}

export function setLook(look: Look): void {
  try {
    localStorage.setItem(KEY, look);
  } catch {
    /* ignore */
  }
  applyLook(look);
}
