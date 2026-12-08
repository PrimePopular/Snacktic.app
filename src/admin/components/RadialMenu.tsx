import { useEffect, useMemo, useState } from 'react';
import type { CSSProperties } from 'react';

export interface RadialItem {
  id: string;
  label: string;
}

export interface RadialGroup {
  id: string;
  label: string;
  items: RadialItem[];
}

interface RadialMenuProps {
  groups: RadialGroup[];
  currentId: string;
  onPick: (id: string) => void;
  onClose: () => void;
}

/** Places n bubbles evenly on a circle, starting at the top. */
function ring(n: number, radius: number): { x: number; y: number }[] {
  return Array.from({ length: n }, (_, i) => {
    const a = (i / n) * Math.PI * 2 - Math.PI / 2;
    return { x: Math.round(Math.cos(a) * radius), y: Math.round(Math.sin(a) * radius) };
  });
}

/**
 * The admin menu: a circle of bubbles. The first ring shows the groups; tapping one opens a ring of its pages.
 * Bubbles spring out from the centre. A person with only one group goes straight to its pages.
 */
export function RadialMenu({ groups, currentId, onPick, onClose }: RadialMenuProps) {
  const only = groups.length === 1 ? groups[0].id : null;
  const [level, setLevel] = useState<string | null>(only);
  const [ready, setReady] = useState(false);
  const group = groups.find((g) => g.id === level) ?? null;
  const entries: RadialItem[] = group ? group.items : groups;
  const big = group ? group.items.length > 6 : groups.length > 4;
  const radius = group ? (big ? 128 : 108) : 104;
  const points = useMemo(() => ring(entries.length, radius), [entries.length, radius]);
  const scale = Math.min(1, (Math.min(window.innerWidth, 420) - 24) / 340);

  // Every time the ring changes, start the bubbles in the middle and let them spring outward.
  useEffect(() => {
    setReady(false);
    const id = window.requestAnimationFrame(() => window.requestAnimationFrame(() => setReady(true)));
    return () => window.cancelAnimationFrame(id);
  }, [level]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const centre = group && !only ? { label: 'Back', action: () => setLevel(null) } : { label: 'Close', action: onClose };

  return (
    <div className="radial-backdrop" onClick={onClose}>
      <div className="radial-stage" role="dialog" aria-modal="true" aria-label="Admin menu" onClick={(e) => e.stopPropagation()} style={{ transform: `scale(${scale})` }}>
        <p className="radial-title">{group ? group.label : 'Where to?'}</p>
        <div className={`radial${ready ? ' radial--open' : ''}`} key={level ?? 'groups'}>
          {entries.map((entry, i) => {
            const isGroup = !group;
            const on = group ? entry.id === currentId : groups.some((g) => g.id === entry.id && g.items.some((it) => it.id === currentId));
            return (
              <button
                key={entry.id}
                type="button"
                className={`radial__bubble${isGroup ? ' radial__bubble--group' : ''}${on ? ' radial__bubble--on' : ''}`}
                style={{ '--x': `${points[i].x}px`, '--y': `${points[i].y}px`, '--i': i } as CSSProperties}
                aria-current={group && on ? 'page' : undefined}
                onClick={() => (isGroup ? setLevel(entry.id) : onPick(entry.id))}
              >
                <span>{entry.label}</span>
                {isGroup && <small>{groups[i].items.length}</small>}
              </button>
            );
          })}
          <button type="button" className="radial__centre" onClick={centre.action}>
            {centre.label}
          </button>
        </div>
      </div>
    </div>
  );
}
