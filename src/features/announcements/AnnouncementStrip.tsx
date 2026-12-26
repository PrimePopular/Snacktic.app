import { useEffect, useState } from 'react';
import { useAuth } from '../authentication';
import { listLiveAnnouncements } from './announcementsService';
import type { Announcement } from './announcements.types';

const KEY = 'snacktic.annSeen';
const read = (): string[] => { try { return JSON.parse(localStorage.getItem(KEY) ?? '[]') as string[]; } catch { return []; } };

/** A major announcement stays at the top of every page until the person has opened it and tapped "Got it". */
export function AnnouncementStrip() {
  const { status } = useAuth();
  const [item, setItem] = useState<Announcement | null>(null);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (status === 'loading') return undefined;
    let on = true;
    void listLiveAnnouncements().then((list) => {
      const seen = read();
      const next = list.find((a) => a.level === 'major' && !seen.includes(a.id)) ?? null;
      if (on) setItem(next);
    }, () => undefined);
    return () => { on = false; };
  }, [status]);
  if (!item) return null;
  const done = () => { try { localStorage.setItem(KEY, JSON.stringify([...read(), item.id].slice(-50))); } catch { /* private mode */ } setItem(null); };
  return (
    <section className="ann-strip" aria-label="Announcement">
      <button type="button" className="ann-strip__main" onClick={() => setOpen((o) => !o)} aria-expanded={open}>
        <strong>{item.title}</strong>
        <span>{open ? 'Hide' : 'Read'}</span>
      </button>
      {open && <p className="ann-strip__body">{item.body}</p>}
      {open && <button type="button" className="ann-strip__ok" onClick={done}>Got it</button>}
    </section>
  );
}
