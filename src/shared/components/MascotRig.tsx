import { useEffect, useRef, useState } from 'react';
import type { CSSProperties } from 'react';

export type Expression = 'idle' | 'happy' | 'wow' | 'sad' | 'think' | 'love' | 'wink' | 'angry' | 'sparkle';

// Picture sizes inside the base picture (619 x 700): where the face parts go, as a share of its width and height.
const EYES: Record<string, { file: string; w: number }> = {
  default: { file: 'default', w: 360 }, arcs: { file: 'arcs', w: 363 }, wink: { file: 'wink', w: 348 }, sad: { file: 'sad', w: 379 },
  angry: { file: 'angry', w: 327 }, wow: { file: 'wow', w: 332 }, smile: { file: 'smile', w: 379 }, sparkle: { file: 'sparkle', w: 344 }, heart: { file: 'heart', w: 338 },
};
const MOUTHS: Record<string, { file: string; w: number }> = {
  cat: { file: '00', w: 161 }, big: { file: '01', w: 162 }, grin: { file: '02', w: 152 }, o: { file: '03', w: 87 }, flat: { file: '04', w: 114 },
  smile: { file: '05', w: 185 }, tongue: { file: '07', w: 178 }, wavy: { file: '10', w: 178 }, sad: { file: '11', w: 178 }, wow: { file: '13', w: 146 },
  small: { file: '15', w: 128 }, heart: { file: '22', w: 130 },
};
const FACE: Record<Expression, { eyes: string; mouth: string }> = {
  idle: { eyes: 'default', mouth: 'smile' },
  happy: { eyes: 'arcs', mouth: 'grin' },
  wow: { eyes: 'wow', mouth: 'o' },
  sad: { eyes: 'sad', mouth: 'sad' },
  think: { eyes: 'default', mouth: 'flat' },
  love: { eyes: 'heart', mouth: 'heart' },
  wink: { eyes: 'wink', mouth: 'tongue' },
  angry: { eyes: 'angry', mouth: 'wavy' },
  sparkle: { eyes: 'sparkle', mouth: 'big' },
};
const TALK = ['smile', 'big', 'small', 'smile', 'grin', 'o'];
const W = 619;
const H = 700;
const EYE_K = 0.76;
const MOUTH_K = 0.44;

/**
 * The Snacktic mascot built from the owner's artwork in layers: body, eyes and mouth are separate pictures, so it can change its
 * expression, blink, look toward something, lean, and move its mouth while it "talks".
 */
export function MascotRig({ expression = 'idle', talking = false, look, lean = 0, size = 150, bob = true }: {
  expression?: Expression; talking?: boolean; look?: { x: number; y: number } | null; lean?: number; size?: number; bob?: boolean;
}) {
  const [talkIdx, setTalkIdx] = useState(0);
  const root = useRef<HTMLSpanElement>(null);
  // The eyes follow your finger or mouse (big mascots only, and only when the screen is not already steering them).
  const [gaze, setGaze] = useState<{ x: number; y: number } | null>(null);
  const [poke, setPoke] = useState<Expression | null>(null);
  useEffect(() => {
    if (look !== undefined || size < 90) return undefined;
    let raf = 0;
    const move = (e: PointerEvent) => {
      if (raf) return;
      raf = window.requestAnimationFrame(() => {
        raf = 0;
        const r = root.current?.getBoundingClientRect();
        if (!r || r.width === 0) return;
        const dx = (e.clientX - (r.left + r.width / 2)) / 220;
        const dy = (e.clientY - (r.top + r.height * 0.4)) / 220;
        setGaze({ x: Math.max(-1, Math.min(1, dx)), y: Math.max(-1, Math.min(1, dy)) });
      });
    };
    window.addEventListener('pointermove', move, { passive: true });
    return () => { window.removeEventListener('pointermove', move); if (raf) window.cancelAnimationFrame(raf); };
  }, [look, size]);
  // Tap the mascot: it answers with a happy face (hearts on a second tap in a row).
  const pokes = useRef(0);
  function tap() {
    pokes.current += 1;
    setPoke(pokes.current % 3 === 0 ? 'love' : pokes.current % 3 === 1 ? 'happy' : 'wink');
    window.setTimeout(() => setPoke(null), 1100);
  }
  useEffect(() => {
    if (!talking) return;
    const id = window.setInterval(() => setTalkIdx((i) => (i + 1) % TALK.length), 130);
    return () => window.clearInterval(id);
  }, [talking]);
  // Feels alive: now and then an idle mascot winks or smiles by itself.
  const [flick, setFlick] = useState<Expression | null>(null);
  useEffect(() => {
    if (expression !== 'idle' || talking) { setFlick(null); return; }
    let t: number;
    const loop = () => {
      t = window.setTimeout(() => {
        setFlick(Math.random() < 0.5 ? 'wink' : 'happy');
        t = window.setTimeout(() => { setFlick(null); loop(); }, 900);
      }, 2800 + Math.random() * 3500);
    };
    loop();
    return () => window.clearTimeout(t);
  }, [expression, talking]);
  const face = FACE[poke ?? flick ?? expression];
  const eyes = EYES[face.eyes];
  const mouthKey = talking && (expression === 'idle' || expression === 'happy' || expression === 'think') ? TALK[talkIdx] : face.mouth;
  const mouth = MOUTHS[mouthKey];
  const eye = look ?? gaze;
  const lx = Math.max(-1, Math.min(1, eye?.x ?? 0)) * 9;
  const ly = Math.max(-1, Math.min(1, eye?.y ?? 0)) * 6;
  const height = (size * H) / W;
  const pct = (v: number, total: number) => `${(v / total) * 100}%`;
  const wrap: CSSProperties = { width: size, height, transform: `rotate(${lean}deg)` };
  return (
    <span ref={root} className={`rig${bob ? ' rig--bob' : ''}`} style={wrap} role="img" aria-label="The Snacktic mascot" onPointerDown={tap}>
      <img className="rig__base" src="/mascot/rig/base.webp" alt="" draggable={false} />
      <span className="rig__cheek" style={{ left: pct(175.7, W), top: pct(363, H), width: '16%' }} aria-hidden="true" />
      <span className="rig__cheek" style={{ left: pct(476.2, W), top: pct(358.5, H), width: '16%' }} aria-hidden="true" />
      <span className="rig__eyes" style={{ left: pct(325.3, W), top: pct(296, H), width: pct(eyes.w * EYE_K, W), transform: `translate(calc(-50% + ${lx}px), calc(-50% + ${ly}px))` }}>
        <img className={face.eyes === 'default' || face.eyes === 'sparkle' || face.eyes === 'wow' ? 'rig__blink' : ''} src={`/mascot/rig/eyes-${eyes.file}.webp`} alt="" draggable={false} />
      </span>
      <img className="rig__mouth" src={`/mascot/rig/mouth-${mouth.file}.webp`} alt="" draggable={false} style={{ left: pct(326.6, W), top: pct(354.6, H), width: pct(mouth.w * MOUTH_K, W), transform: `translate(calc(-50% + ${lx * 0.5}px), -50%)` }} />
    </span>
  );
}
