import { useEffect, useMemo, useState } from 'react';
import { EventCard, listCategories, listUpcomingEvents } from '../../features/events';
import type { EventCategory, EventItem } from '../../features/events';
import { savedKeys } from '../../features/recommendations';
import { Button, EmptyState, Loading, PageHeader, TextField } from '../../shared/components';

type When = 'all' | 'week' | 'month' | 'pick';

const DAY = 86_400_000;

function dayStart(d: Date): number {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
}

/** Events the student hearted, soonest first. Filter by the day the event happens, not the day it was saved. */
export default function SavedEventsPage() {
  const [events, setEvents] = useState<EventItem[] | null>(null);
  const [categories, setCategories] = useState<EventCategory[]>([]);
  const [failed, setFailed] = useState(false);
  const [when, setWhen] = useState<When>('all');
  const [day, setDay] = useState('');

  useEffect(() => {
    let alive = true;
    void Promise.all([listUpcomingEvents(), listCategories('event')])
      .then(([items, cats]) => {
        if (!alive) return;
        const saved = savedKeys();
        setEvents(items.filter((e) => saved.has(`event:${e.id}`)).sort((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt)));
        setCategories(cats);
      })
      .catch(() => alive && setFailed(true));
    return () => {
      alive = false;
    };
  }, []);

  const shown = useMemo(() => {
    if (!events) return [];
    const today = dayStart(new Date());
    return events.filter((e) => {
      const start = Date.parse(e.startsAt);
      const end = Date.parse(e.expiresAt);
      if (when === 'week') return start < today + 7 * DAY && end > today;
      if (when === 'month') return start < today + 31 * DAY && end > today;
      if (when === 'pick' && day) {
        const [y, m, d] = day.split('-').map(Number);
        const from = new Date(y, m - 1, d).getTime();
        return start < from + DAY && end > from;
      }
      return true;
    });
  }, [events, when, day]);

  if (failed) return <EmptyState title="We couldn't load your saved events">Check your connection and try again.</EmptyState>;
  if (events === null) return <Loading label="Loading saved events" />;

  return (
    <>
      <PageHeader title="Saved events" description="Events you tapped the heart on, in the order they happen. You get a reminder a day or two before." />
      {events.length === 0 ? (
        <EmptyState title="Nothing saved yet" action={<Button to="/discover">Browse events</Button>}>
          Tap the heart on an event in Discover and it will wait for you here.
        </EmptyState>
      ) : (
        <>
          <div className="filter-sheet__options" role="group" aria-label="When it happens">
            {([['all', 'All'], ['week', 'Next 7 days'], ['month', 'Next 30 days'], ['pick', 'Pick a date']] as [When, string][]).map(([w, label]) => (
              <button key={w} type="button" aria-pressed={when === w} onClick={() => setWhen(w)}>{label}</button>
            ))}
          </div>
          {when === 'pick' && <TextField label="Event day" type="date" value={day} onChange={(e) => setDay(e.target.value)} />}
          {shown.length === 0 ? (
            <p className="events-none text-secondary">None of your saved events happen then.</p>
          ) : (
            <ul className="event-grid">
              {shown.map((e) => (
                <li key={e.id}>
                  <EventCard event={e} category={categories.find((c) => c.id === e.categoryId)} />
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </>
  );
}
