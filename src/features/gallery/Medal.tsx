import type { CSSProperties } from 'react';

function hash(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function polygon(points: number, inner: number): string {
  const out: string[] = [];
  const steps = inner < 1 ? points * 2 : points;
  for (let i = 0; i < steps; i++) {
    const r = inner < 1 && i % 2 === 1 ? inner : 1;
    const a = (i / steps) * Math.PI * 2 - Math.PI / 2;
    out.push(`${(50 + 50 * r * Math.cos(a)).toFixed(1)}% ${(50 + 50 * r * Math.sin(a)).toFixed(1)}%`);
  }
  return `polygon(${out.join(',')})`;
}

const SHAPES = ['circle(50%)', polygon(6, 1), polygon(8, 1), polygon(8, 0.82), polygon(12, 0.88), polygon(5, 0.62), 'inset(4% round 28%)', polygon(10, 0.9)];

/** The look of a badge, worked out from its game id, so every game's badge is different: shape, rim colour and pattern. */
export function medalLook(seed: string) {
  const h = hash(seed || 'x');
  return { shape: SHAPES[h % SHAPES.length], rim: `hsl(${(h >> 3) % 360} 70% 55%)`, segments: 6 + ((h >> 11) % 9) };
}

/** A medal: a shaped disc with a pattern, a symbol in the middle and a small ribbon. Pass `seed` (the game id) so each game looks different. */
export function Medal({ emoji, color, size = 64, label, seed = '' }: { emoji: string; color: string; size?: number; label?: string; seed?: string }) {
  const look = medalLook(seed);
  const style = { width: size, height: size * 1.25, '--medal': color, '--rim': look.rim, '--segments': look.segments } as CSSProperties;
  return (
    <span className="medal" style={style} role={label ? 'img' : undefined} aria-label={label} aria-hidden={label ? undefined : true}>
      <span className="medal__ribbon" />
      <span className="medal__disc" style={{ width: size, height: size, clipPath: look.shape }}>
        <span className="medal__pattern" />
        <span className="medal__face" style={{ fontSize: size * 0.46 }}>{emoji}</span>
      </span>
    </span>
  );
}
