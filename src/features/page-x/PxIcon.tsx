import { useEffect, useRef, useState } from 'react';
import type { PointerEvent } from 'react';

const KEY = 'snacktic.px.pos';
const SIZE = 48;

interface Pos {
  x: number;
  y: number;
}

function bounds() {
  // keep it clear of the header at the top and the menu bar at the bottom
  return { minX: 8, maxX: Math.max(8, window.innerWidth - SIZE - 8), minY: 76, maxY: Math.max(76, window.innerHeight - SIZE - 110) };
}

function clamp(p: Pos): Pos {
  const b = bounds();
  return { x: Math.min(b.maxX, Math.max(b.minX, p.x)), y: Math.min(b.maxY, Math.max(b.minY, p.y)) };
}

function start(): Pos {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Pos | null;
    if (saved && typeof saved.x === 'number' && typeof saved.y === 'number') return clamp(saved);
  } catch {
    /* no saved place */
  }
  return clamp({ x: 12, y: window.innerHeight * 0.55 });
}

/**
 * The little Page X orb. It drifts slowly around the screen so it is easy to miss and fun to spot, and a student can drag it to
 * where they like (it then stays still for a while). A tap opens Page X; a drag never does.
 */
export function PxIcon({ onOpen }: { onOpen: () => void }) {
  const [pos, setPos] = useState<Pos>(start);
  const [dragging, setDragging] = useState(false);
  const drag = useRef<{ dx: number; dy: number; moved: boolean } | null>(null);
  const quietUntil = useRef(0);
  const wasDrag = useRef(false);

  // Drift to a new spot every so often, slowly. Not while it is being held, and not for a while after a drag.
  useEffect(() => {
    const reduced = typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced) return;
    const id = window.setInterval(() => {
      if (drag.current || Date.now() < quietUntil.current || document.visibilityState !== 'visible') return;
      const b = bounds();
      setPos({ x: b.minX + Math.random() * (b.maxX - b.minX), y: b.minY + Math.random() * (b.maxY - b.minY) });
    }, 11_000);
    return () => window.clearInterval(id);
  }, []);

  function down(e: PointerEvent<HTMLButtonElement>) {
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { dx: e.clientX - pos.x, dy: e.clientY - pos.y, moved: false };
  }
  function move(e: PointerEvent<HTMLButtonElement>) {
    const d = drag.current;
    if (!d) return;
    const next = { x: e.clientX - d.dx, y: e.clientY - d.dy };
    if (!d.moved && Math.hypot(next.x - pos.x, next.y - pos.y) < 6) return;
    d.moved = true;
    setDragging(true);
    setPos(clamp(next));
  }
  function up() {
    const d = drag.current;
    drag.current = null;
    setDragging(false);
    if (!d) return;
    if (d.moved) {
      // the browser sends a click after a drag too: swallow that one
      wasDrag.current = true;
      window.setTimeout(() => { wasDrag.current = false; }, 400);
      quietUntil.current = Date.now() + 60_000;
      try {
        localStorage.setItem(KEY, JSON.stringify(pos));
      } catch {
        /* the spot just is not remembered */
      }
    }
  }

  // Opening happens on the click (after the finger lifts), never on pointer-up: otherwise the same touch lands on the dialog's
  // backdrop a moment later and closes Page X as soon as it opens.
  function click() {
    if (wasDrag.current) return;
    onOpen();
  }

  return (
    <button
      type="button"
      className={`px-icon${dragging ? ' is-dragging' : ''}`}
      style={{ transform: `translate(${pos.x}px, ${pos.y}px)` }}
      aria-label="Open Page X"
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={up}
      onPointerCancel={up}
      onClick={click}
    >
      <svg className="px-icon__svg" viewBox="0 0 48 48" aria-hidden="true" focusable="false">
        <defs>
          <radialGradient id="px-g" cx="38%" cy="30%" r="80%"><stop offset="0" stopColor="#fff2c9" /><stop offset=".45" stopColor="#ff9a6b" /><stop offset="1" stopColor="#e1425f" /></radialGradient>
          <linearGradient id="px-h" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#ffd36b" /><stop offset="1" stopColor="#ff6fa1" /></linearGradient>
        </defs>
        <circle className="px-icon__halo" cx="24" cy="24" r="22" fill="none" stroke="url(#px-h)" strokeWidth="2" strokeDasharray="3 5" />
        <path d="M24 5 L28.500 16.500 L41 18 L31.500 26.500 L34 39 L24 32.500 L14 39 L16.500 26.500 L7 18 L19.500 16.500 Z" fill="url(#px-g)" stroke="#fff6e2" strokeWidth="1.400" strokeLinejoin="round" />
        <path d="M24 5 L28.500 16.500 L24 24 L19.500 16.500 Z" fill="#fff" opacity=".35" />
        <text x="24" y="28.500" textAnchor="middle" fontSize="13" fontWeight="800" fill="#4a1f2b" style={{ fontFamily: 'var(--font-heading)' }}>X</text>
        <circle className="px-icon__spark" cx="40" cy="8" r="2" fill="#fff" />
      </svg>
    </button>
  );
}
