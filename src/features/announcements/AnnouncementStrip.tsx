import { useEffect, useId, useState } from 'react';
import { useAuth } from '../authentication';
import { pictureUrl } from '../../services/pictures';
import { Modal } from '../../shared/components';
import { listLiveAnnouncements } from './announcementsService';
import type { Announcement } from './announcements.types';

const KEY = 'snacktic.annSeen';
const read = (): string[] => { try { return JSON.parse(localStorage.getItem(KEY) ?? '[]') as string[]; } catch { return []; } };

/**
 * A major announcement pops up on the screen, wherever the person is. It appears once, until they tap "Got it".
 * The app checks again every few minutes and whenever the person comes back to it.
 */
export function AnnouncementStrip() {
  const { status } = useAuth();
  const [item, setItem] = useState<Announcement | null>(null);
  const titleId = useId();
  useEffect(() => {
    if (status === 'loading') return undefined;
    let on = true;
    const check = () => {
      if (document.visibilityState !== 'visible') return;
      void listLiveAnnouncements().then((list) => {
        const seen = read();
        const next = list.find((a) => a.level === 'major' && !seen.includes(a.id)) ?? null;
        if (on) setItem((cur) => cur ?? next);
      }, () => undefined);
    };
    check();
    const t = window.setInterval(check, 3 * 60_000);
    document.addEventListener('visibilitychange', check);
    return () => { on = false; window.clearInterval(t); document.removeEventListener('visibilitychange', check); };
  }, [status]);
  const done = () => {
    if (!item) return;
    try { localStorage.setItem(KEY, JSON.stringify([...read(), item.id].slice(-50))); } catch { /* private mode */ }
    setItem(null);
  };
  return (
    <Modal open={item !== null} onClose={done} labelledBy={titleId} className="ann-pop">
      {item && (
        <div className="ann-pop__in">
          {item.imagePath && <img className="ann-pop__img" src={pictureUrl(item.imagePath)} alt="" />}
          <h2 id={titleId}>{item.title}</h2>
          {item.body && <p>{item.body}</p>}
          <button type="button" className="ann-pop__ok" onClick={done}>Got it</button>
        </div>
      )}
    </Modal>
  );
}
