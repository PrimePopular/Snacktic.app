import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { getTheme, setTheme } from '../../shared/theme';
import type { ThemeChoice as Choice } from '../../shared/theme';
import { getLook, setLook } from '../../shared/look';
import type { Look } from '../../shared/look';
import { DARK_EVENT, darkUnlocked } from '../../features/badges';

const icon = (path: ReactNode) => (
  <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{path}</svg>
);
const options: [Choice, string, ReactNode][] = [
  ['light', 'Light', icon(<><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" /></>)],
  ['dark', 'Dark', icon(<path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8Z" />)],
  ['auto', 'Same as phone', icon(<><rect x="7" y="2" width="10" height="20" rx="2" /><path d="M11 18h2" /></>)],
];

const looks: [Look, string][] = [['pop', 'Sticker'], ['polish', 'Soft'], ['classic', 'Classic']];

/** Appearance: light, dark, or the same as the phone. */
export function ThemePicker() {
  const [value, setValue] = useState<Choice>(getTheme);
  const [look, setLookState] = useState<Look>(getLook);
  const [open, setOpen] = useState(darkUnlocked);
  useEffect(() => { const on = () => setOpen(darkUnlocked()); window.addEventListener(DARK_EVENT, on); return () => window.removeEventListener(DARK_EVENT, on); }, []);
  return (
    <div className="theme-picker" role="group" aria-label="Appearance">
      <span className="theme-picker__label">Appearance</span>
      <div className="theme-picker__row">
        {options.map(([v, label, svg]) => (
          <button key={v} type="button" className="theme-picker__btn" aria-pressed={value === v} disabled={v !== 'light' && !open} onClick={() => { setValue(v); setTheme(v); }}>
            {svg}
            <span>{label}</span>
          </button>
        ))}
      </div>
      {!open && <small className="text-secondary">Dark mode is locked. Open Snacktic between 9pm and midnight to earn the Night Crawler badge and unlock it.</small>}
      <span className="theme-picker__label">Look</span>
      <div className="theme-picker__row">
        {looks.map(([v, label]) => (
          <button key={v} type="button" className="theme-picker__btn" aria-pressed={look === v} onClick={() => { setLookState(v); setLook(v); }}>
            <span>{label}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
