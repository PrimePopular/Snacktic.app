import { useEffect, useRef, useState } from 'react';

export type MascotMood = 'idle' | 'hop' | 'shake' | 'cheer';

/**
 * The Snacktic guide: the real Snacktic cookie, with a pair of eyes that look at whatever the tour points to (or wherever the
 * person last touched). It floats gently, hops when a new step starts, shakes its head when you tap the wrong place, and cheers
 * when you earn points. Change the key to replay a mood. People who prefer less motion see it still (the CSS turns it off).
 */
export function Mascot({ size = 84, mood = 'idle', burst = false, lookAt }: { size?: number; mood?: MascotMood; burst?: boolean; lookAt?: { x: number; y: number } | null }) {
  const ref = useRef<HTMLSpanElement>(null);
  const [look, setLook] = useState({ x: 0, y: 0 });

  useEffect(() => {
    const el = ref.current;
    if (!lookAt || !el) {
      setLook({ x: 0, y: 0 });
      return;
    }
    const r = el.getBoundingClientRect();
    const dx = lookAt.x - (r.left + r.width / 2);
    const dy = lookAt.y - (r.top + r.height / 2);
    const distance = Math.hypot(dx, dy) || 1;
    const strength = Math.min(1, distance / 140);
    setLook({ x: (dx / distance) * strength, y: (dy / distance) * strength });
  }, [lookAt?.x, lookAt?.y]); // eslint-disable-line react-hooks/exhaustive-deps

  const pupil = { transform: `translate(${look.x * 34}%, ${look.y * 34}%)` };
  return (
    <span ref={ref} className={`mascot mascot--${mood}${burst ? ' mascot--burst' : ''}`} style={{ width: size, height: size }} role="img" aria-label="Snacktic guide, the cookie">
      <span className="mascot__cookie" />
      <span className="mascot__eye mascot__eye--left">
        <span className="mascot__pupil" style={pupil} />
      </span>
      <span className="mascot__eye mascot__eye--right">
        <span className="mascot__pupil" style={pupil} />
      </span>
    </span>
  );
}
