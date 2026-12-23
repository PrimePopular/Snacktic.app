/**
 * The "new look": a polish layer on top of the normal design (softer depth, tidier spacing, gentle motion).
 * On by default. People (and the owner) can switch back to the classic look in Profile > Appearance; saved on this device only.
 * All of the new rules in styles/polish.css only apply while <html data-look="polish"> is set, so classic stays exactly as it was.
 */
export type Look = 'polish' | 'classic';
const KEY = 'snacktic.look';

export function getLook(): Look {
  try {
    return localStorage.getItem(KEY) === 'classic' ? 'classic' : 'polish';
  } catch {
    return 'polish';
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
