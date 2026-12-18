import { useEffect, useId, useMemo, useState } from 'react';
import { EventCard, listCategories, listUpcomingEvents } from '../../features/events';
import type { EventCategory, EventItem } from '../../features/events';
import { readSavedNews, savedKeys } from '../../features/recommendations';
import { listNews, NewsCard } from '../../features/news';
import type { NewsItem } from '../../features/news';
import { Button, EmptyState, Loading, Modal, PageHeader, TextField } from '../../shared/components';

import './saved.css';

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
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<'events' | 'news'>('events');
  const [news, setNews] = useState<NewsItem[]>([]);
  const titleId = useId();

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

  useEffect(() => {
    let alive = true;
    void listNews(100).then((all) => {
      const saved = savedKeys();
      if (!alive) return;
      const live = all.filter((n) => saved.has(`news:${n.id}`));
      const kept = readSavedNews<NewsItem>().filter((n) => saved.has(`news:${n.id}`) && !live.some((l) => l.id === n.id));
      setNews([...live, ...kept]);
    });
    return () => { alive = false; };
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
      <PageHeader title="Saved events" description="Events and stories you saved. Events show in the order they happen, and you get a reminder a day or two before." />
      <div className="saved-tabs" role="tablist">
        <button type="button" role="tab" aria-selected={tab === 'events'} onClick={() => setTab('events')}>Events ({events.length})</button>
        <button type="button" role="tab" aria-selected={tab === 'news'} onClick={() => setTab('news')}>News ({news.length})</button>
      </div>
      {tab === 'news' ? (
        news.length === 0 ? (
          <EmptyState title="No saved news" action={<Button to="/discover">Browse news</Button>}>Tap the heart on a story and it waits for you here.</EmptyState>
        ) : (
          <ul className="event-grid">
            {news.map((n) => (
              <li key={n.id}><NewsCard item={n} /></li>
            ))}
          </ul>
        )
      ) : events.length === 0 ? (
        <EmptyState title="Nothing saved yet" action={<Button to="/discover">Browse events</Button>}>
          Tap the heart on an event in Discover and it will wait for you here.
        </EmptyState>
      ) : (
        <>
          <div className="filter-bar">
            <button type="button" className={`filter-button ${when !== 'all' ? 'filter-button--active' : ''}`} onClick={() => setOpen(true)} aria-haspopup="dialog">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M4 6h16M7 12h10M10 18h4" /></svg>
              {when === 'all' ? 'Filter' : `Filter: ${when === 'week' ? 'Next 7 days' : when === 'month' ? 'Next 30 days' : day ? new Date(`${day}T00:00`).toLocaleDateString(undefined, { day: 'numeric', month: 'short' }) : 'Pick a date'}`}
            </button>
            {when !== 'all' && <button type="button" className="link-button" onClick={() => { setWhen('all'); setDay(''); }}>Clear</button>}
          </div>
          <Modal open={open} onClose={() => setOpen(false)} labelledBy={titleId}>
            <div className="filter-sheet">
              <h2 id={titleId}>When does it happen?</h2>
              <div className="filter-sheet__options" role="group" aria-label="When it happens">
                {([['all', 'All my saved events'], ['week', 'Next 7 days'], ['month', 'Next 30 days'], ['pick', 'Pick a date']] as [When, string][]).map(([w, label]) => (
                  <button key={w} type="button" aria-pressed={when === w} onClick={() => setWhen(w)}>{label}</button>
                ))}
              </div>
              {when === 'pick' && <TextField label="Event day" type="date" value={day} onChange={(e) => setDay(e.target.value)} />}
              <Button onClick={() => setOpen(false)}>Done</Button>
            </div>
          </Modal>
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
