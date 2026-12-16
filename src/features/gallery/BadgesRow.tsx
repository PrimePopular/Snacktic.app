import { useEffect, useState } from 'react';
import { Link } from '../../core/router';
import { Button, Modal } from '../../shared/components';
import { listMyBadges } from './galleryService';
import type { Badge } from './galleryService';
import { Medal } from './Medal';
import './medal.css';

/** Profile: the badges you have earned in the Game gallery. Tap one for its number and code. */
export function BadgesRow() {
  const [badges, setBadges] = useState<Badge[] | null>(null);
  const [open, setOpen] = useState<Badge | null>(null);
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
        <Link to="/gallery" className="text-small">Earn more in the Game gallery</Link>
      </div>
      {badges.length === 0 ? (
        <p className="badges-row__empty">Finish a game in the <Link to="/gallery">Game gallery</Link> to earn your first badge.</p>
      ) : (
        <ul className="badges-row__list">
          {badges.map((b) => (
            <li key={b.gameId}>
              <button type="button" onClick={() => setOpen(b)} aria-label={`${b.name} badge, details`}>
                <Medal emoji={b.emoji} color={b.color} size={56} seed={b.gameId} />
                <span>{b.name}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      <Modal open={open !== null} onClose={() => setOpen(null)} labelledBy="badge-detail-title">
        {open && (
          <div className="badge-card">
            <Medal emoji={open.emoji} color={open.color} size={110} seed={open.gameId} label={`${open.name} badge`} />
            <h2 id="badge-detail-title">{open.name}</h2>
            <p className="text-secondary">Earned by finishing {open.gameTitle}</p>
            <p className="badge-card__no">No. {open.serial}{open.limit ? ` of ${open.limit}` : ''}</p>
            {open.limit ? <p className="text-small text-secondary">Only {open.limit} of these will ever exist.</p> : <p className="text-small text-secondary">{open.issued} given out so far.</p>}
            <p className="text-small text-secondary">Badge code</p>
            <p className="badge-card__code">{open.code}</p>
            <p className="text-small text-secondary">{new Date(open.earnedAt).toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' })}</p>
            <Button to="/gallery">Earn more badges</Button>
            <Button variant="secondary" onClick={() => setOpen(null)}>Close</Button>
          </div>
        )}
      </Modal>
    </section>
  );
}
