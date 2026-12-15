import { useState } from 'react';
import { getTheme, setTheme } from '../../shared/theme';
import type { ThemeChoice as Choice } from '../../shared/theme';

const options: [Choice, string][] = [['light', 'Light'], ['dark', 'Dark'], ['auto', 'Automatic']];

/** Appearance: light, dark, or follow the phone. */
export function ThemePicker() {
  const [value, setValue] = useState<Choice>(getTheme);
  return (
    <div className="theme-picker" role="group" aria-label="Appearance">
      <span className="theme-picker__label">Appearance</span>
      <div className="filter-sheet__options">
        {options.map(([v, label]) => (
          <button key={v} type="button" aria-pressed={value === v} onClick={() => { setValue(v); setTheme(v); }}>{label}</button>
        ))}
      </div>
    </div>
  );
}
