import type { CSSProperties } from 'react';

/** A round medal: a coloured disc with a ring, a symbol in the middle and a small ribbon. */
export function Medal({ emoji, color, size = 64, label }: { emoji: string; color: string; size?: number; label?: string }) {
  return (
    <span className="medal" style={{ width: size, height: size * 1.25, '--medal': color } as CSSProperties} role={label ? 'img' : undefined} aria-label={label} aria-hidden={label ? undefined : true}>
      <span className="medal__ribbon" />
      <span className="medal__disc" style={{ width: size, height: size, fontSize: size * 0.5 }}>{emoji}</span>
    </span>
  );
}
