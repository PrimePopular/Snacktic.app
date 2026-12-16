import { useEffect, useState } from 'react';
import { Link } from '../../core/router';
import { listMyBadges } from './galleryService';
import type { Badge } from './galleryService';
import { Medal } from './Medal';
import './medal.css';

/** Profile: the badges you have earned in the Game gallery. */
export function BadgesRow() {
  const [badges, setBadges] = useState<Badge[] | null>(null);
  useEffect(() => {
    let alive = true;
    void listMyBadges().then((b) => alive && setBadges(b));
    return () => { alive = false; };
  }, []);
  if (badges === null) return null;
  return (
    <section className="badges-row" aria-label="My badges">
      <div className="badges-row__head">
        <strong>My badges</strong>
        <Link to="/gallery" className="text-small">Game gallery</Link>
      </div>
      {badges.length === 0 ? (
        <p className="badges-row__empty">Finish a game in the Game gallery to earn your first badge.</p>
      ) : (
        <ul className="badges-row__list">
          {badges.map((b) => (
            <li key={b.gameId}>
              <Medal emoji={b.emoji} color={b.color} size={56} label={`${b.name} badge`} />
              <span>{b.name}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
