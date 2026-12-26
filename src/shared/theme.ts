/** Light, dark or automatic (follows the phone). Saved on this device only. */
const darkUnlockedNow = (): boolean => { try { return localStorage.getItem('snacktic.darkUnlocked') === '1'; } catch { return false; } };

export type ThemeChoice = 'light' | 'dark' | 'auto';
const KEY = 'snacktic.theme';

export function getTheme(): ThemeChoice {
  try {
    const v = localStorage.getItem(KEY);
    return v === 'dark' || v === 'auto' ? v : 'light';
  } catch {
    return 'light';
  }
}

function wantsDark(choice: ThemeChoice): boolean {
  // Dark mode is a reward: it opens once the Night Crawler badge is earned (the team always has it).
  if (!darkUnlockedNow()) return false;
  if (choice === 'dark') return true;
  if (choice === 'light') return false;
  return typeof matchMedia === 'function' && matchMedia('(prefers-color-scheme: dark)').matches;
}

export function applyTheme(choice: ThemeChoice = getTheme()): void {
  const dark = wantsDark(choice);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', dark ? '#000000' : '#35231F');
}

export function setTheme(choice: ThemeChoice): void {
  try {
    localStorage.setItem(KEY, choice);
  } catch {
    /* ignore */
  }
  applyTheme(choice);
}

export function initTheme(): void {
  applyTheme();
  if (typeof matchMedia === 'function') matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => applyTheme());
  window.addEventListener('snacktic:dark-unlock', () => applyTheme());
}
