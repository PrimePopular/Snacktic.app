import { useEffect, useState } from 'react';
import '../../pages/anonymous/anonymous.css';
import { CheckboxField } from '../../shared/components';
import { Link } from '../../core/router';
import { listAnonFeed, useAnonStatus } from './anonymousService';
import type { AnonPost } from './anonymousService';

const KEY = 'snacktic.anonHome';

export function getAnonHome(): boolean {
  try { return localStorage.getItem(KEY) === '1'; } catch { return false; }
}
export function setAnonHome(on: boolean): void {
  try { localStorage.setItem(KEY, on ? '1' : '0'); } catch { /* ignore */ }
}

/** Profile row: Anonymous nights sits right under the name, with a switch for showing it on Home. */
export function AnonProfileRow() {
  const status = useAnonStatus();
  const [onHome, setOnHome] = useState(getAnonHome());
  return (
    <div className={`anon-row${status.open ? ' anon-row--open' : ''}`}>
      <Link to="/anonymous" className="anon-row__main">
        <span className="anon-row__title">Anonymous nights</span>
        <span className="anon-row__sub">{status.open ? 'Open now. Say it, nobody sees your name.' : 'Opens Friday 9pm. Read what students shared.'}</span>
      </Link>
      <div className="anon-row__toggle">
        <CheckboxField checked={onHome} onChange={(e) => { setOnHome(e.target.checked); setAnonHome(e.target.checked); }}>
          Show on my Home
        </CheckboxField>
      </div>
    </div>
  );
}

/** Home card: one recent anonymous post, only for people who switched it on in Profile. */
export function AnonHomeCard() {
  const [post, setPost] = useState<AnonPost | null>(null);
  const on = getAnonHome();
  useEffect(() => {
    if (!on) return;
    let alive = true;
    void listAnonFeed().then((rows) => {
      if (alive && rows.length > 0) setPost(rows[Math.floor(Math.random() * Math.min(rows.length, 8))]);
    }).catch(() => undefined);
    return () => { alive = false; };
  }, [on]);
  if (!on || !post) return null;
  return (
    <Link to="/anonymous" className="anon-home">
      <span className="anon-home__tag">Anonymous nights</span>
      <p>{post.body.length > 180 ? `${post.body.slice(0, 180)}…` : post.body}</p>
      <span className="anon-home__more">{post.penName ?? 'Anonymous'} · Read more</span>
    </Link>
  );
}
