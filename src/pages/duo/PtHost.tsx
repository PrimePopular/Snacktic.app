import { useEffect, useState } from 'react';
import { MascotRig } from '../../shared/components/MascotRig';
import type { Expression } from '../../shared/components/MascotRig';

/** The mascot talking to you in Play Together: it speaks (mouth moves) whenever its words change, and its face matches the moment. */
export function PtHost({ expression = 'idle', text, size = 96 }: { expression?: Expression; text: string; size?: number }) {
  const [talking, setTalking] = useState(true);
  useEffect(() => {
    setTalking(true);
    const id = window.setTimeout(() => setTalking(false), Math.min(2600, 500 + text.length * 35));
    return () => window.clearTimeout(id);
  }, [text]);
  return (
    <div className="pt-host">
      <MascotRig expression={expression} talking={talking} size={size} />
      <p className="pt-host__bubble" role="status" key={text}>{text}</p>
    </div>
  );
}
