import { useEffect, useState } from 'react';
import { detectiveBadgeList } from './earnedService';
import type { ListedBadge } from './earnedService';
import { Medal } from '../gallery';
import '../gallery/medal.css';

/** Only Detectives see this: every special badge there is, by name. Never how to earn one. */
export function DetectiveList({ held }: { held: boolean }) {
  const [list, setList] = useState<ListedBadge[]>([]);
  useEffect(() => { if (held) void detectiveBadgeList().then(setList); else setList([]); }, [held]);
  if (!held || list.length === 0) return null;
  return (
    <section aria-label="Detective list">
      <h3 className="pf-sub">Every badge there is</h3>
      <ul className="detlist">
        {list.map((b) => (
          <li key={b.ref} className={b.have ? 'detlist__have' : undefined}>
            <Medal emoji={b.emoji} color={b.color} seed={b.ref} size={48} label={b.name} />
            <span>{b.name}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
