import { useEffect, useState } from 'react';
import { useAuth } from '../authentication';
import { listGoingEvents } from './goingService';
import type { EventItem } from './events.types';

const KEY = 'snacktic.goingRemind';
const today = () => new Date().toISOString().slice(0, 10);
const readDone = (): string[] => { try { return JSON.parse(localStorage.getItem(KEY) ?? '[]') as string[]; } catch { return []; } };

/** Home reminder for events you said you are going to: shown 2 days before and again on the day. */
export function GoingReminder() {
  const { profile, status } = useAuth();
  const [items, setItems] = useState<EventItem[]>([]);
  const [, bump] = useState(0);
  useEffect(() => {
    if (status !== 'signed-in' || !profile) return undefined;
    let on = true;
    void listGoingEvents(profile.id).then((list) => {
      const now = Date.now();
      const soon = list.filter((e) => { const s = Date.parse(e.startsAt); return s > now - 3600_000 && s - now < 2 * 86_400_000 + 3600_000 * 12; });
      if (on) setItems(soon);
    }, () => undefined);
    return () => { on = false; };
  }, [status, profile]);
  const done = readDone();
  const show = items.filter((e) => !done.includes(`${e.id}:${today()}`));
  if (show.length === 0) return null;
  const e = show[0];
  const start = new Date(e.startsAt);
  const days = Math.round((new Date(start.getFullYear(), start.getMonth(), start.getDate()).getTime() - new Date(new Date().getFullYear(), new Date().getMonth(), new Date().getDate()).getTime()) / 86_400_000);
  const when = days <= 0 ? 'today' : days === 1 ? 'tomorrow' : 'in 2 days';
  return (
    <section className="going-remind" aria-label="Event reminder">
      <span><strong>{e.name}</strong> is {when} at {start.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}. You said you are going.</span>
      <button type="button" className="link-button" onClick={() => { try { localStorage.setItem(KEY, JSON.stringify([...done, `${e.id}:${today()}`].slice(-40))); } catch { /* private mode */ } bump((n) => n + 1); }}>Got it</button>
    </section>
  );
}
