import { useEffect, useState } from 'react';
import { Link, useRoutePath } from '../../core/router';
import { StarIcon } from './FfIcons';
import { useLiveFindFriend } from './useLiveFindFriend';
import './find-a-friend.css';

function left(endsAt: string, now: number): string {
  const minutes = Math.max(1, Math.floor((Date.parse(endsAt) - now) / 60_000));
  if (minutes < 60) return `Ends in ${minutes} min`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `Ends in ${hours} h`;
  return `Ends in ${Math.floor(hours / 24)} d`;
}

/** A banner shown on every screen while Find a Friend is live. It disappears on its own when the challenge ends. */
export function FindFriendTag() {
  const live = useLiveFindFriend();
  const path = useRoutePath();
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), 60_000);
    return () => window.clearInterval(t);
  }, []);
  if (!live || path === '/find-a-friend') return null;
  return (
    <Link to="/find-a-friend" className="ff-tag">
      <span className="ff-tag__badge" aria-hidden="true">
        <StarIcon />
      </span>
      <span className="ff-tag__text">
        <strong>{live.name} is live!</strong>
        <span>{left(live.endsAt, now)}</span>
      </span>
    </Link>
  );
}
