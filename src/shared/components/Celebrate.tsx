import { useEffect, useState } from 'react';
import type { CSSProperties } from 'react';

const COLORS = ['#f5a54a', '#ff8a5c', '#6b3f26', '#ffd9a0', '#c0392b', '#7fb069'];
const PIECES = Array.from({ length: 22 }, (_, i) => {
  const angle = (i / 22) * Math.PI * 2 + (i % 3) * 0.2;
  const dist = 90 + ((i * 37) % 80);
  return { x: Math.round(Math.cos(angle) * dist), y: Math.round(Math.sin(angle) * dist) - 40, r: (i * 53) % 360, c: COLORS[i % COLORS.length], d: (i % 5) * 30 };
});

/** A short burst of confetti from the middle of the screen, for the good moment at the end of a task. Mount it with a new key each time. */
export function Celebrate() {
  const [on, setOn] = useState(true);
  useEffect(() => {
    try {
      navigator.vibrate?.([18, 40, 18]);
    } catch {
      /* not supported */
    }
    const t = window.setTimeout(() => setOn(false), 1800);
    return () => window.clearTimeout(t);
  }, []);
  if (!on) return null;
  return (
    <div className="celebrate" aria-hidden="true">
      {PIECES.map((p, i) => (
        <span key={i} style={{ '--x': `${p.x}px`, '--y': `${p.y}px`, '--r': `${p.r}deg`, '--d': `${p.d}ms`, background: p.c } as CSSProperties} />
      ))}
    </div>
  );
}
