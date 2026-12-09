import { Fragment, useEffect, useMemo, useState } from 'react';
import { listNews, NewsCard, rankNews, topicLabels } from '../../features/news';
import type { NewsItem, Topic } from '../../features/news';
import { EventCard, listUpcomingEvents } from '../../features/events';
import type { EventItem } from '../../features/events';
import { getTopicAffinities } from '../../features/recommendations';
import { getCampusPlace, getSavedPlace } from '../../features/weather';
import { EmptyState, Loading, PageHeader } from '../../shared/components';
import '../../features/news/news.css';

type View = 'you' | 'latest' | 'near';

/** The first word or two of a place name, used to spot stories that mention where the student is. */
function placeWords(name: string): string[] {
  return name
    .split(',')
    .map((s) => s.trim().toLowerCase())
    .filter((s) => s.length >= 4)
    .slice(0, 2);
}

/** News: a scrollable feed picked for the student, with Latest and Near you. Stories come from the automatic fetcher. */
export default function NewsPage() {
  const [items, setItems] = useState<NewsItem[] | null>(null);
  const [view, setView] = useState<View>('you');
  const [topic, setTopic] = useState<Topic | 'all'>('all');
  const [words, setWords] = useState<string[]>([]);
  const [events, setEvents] = useState<EventItem[]>([]);

  useEffect(() => {
    let active = true;
    void listNews(60).then((list) => active && setItems(list));
    void listUpcomingEvents().then((list) => active && setEvents(list)).catch(() => undefined);
    void (async () => {
      const place = getSavedPlace() ?? (await getCampusPlace().catch(() => null));
      if (active && place) setWords(placeWords(place.name));
    })();
    return () => {
      active = false;
    };
  }, []);

  const ranked = useMemo(() => (items ? rankNews(items, getTopicAffinities(), Date.now()) : []), [items]);
  const near = useMemo(
    () => ranked.filter((r) => words.some((w) => `${r.item.title} ${r.item.summary}`.toLowerCase().includes(w))),
    [ranked, words],
  );
  const base =
    view === 'latest'
      ? ranked.slice().sort((a, b) => Date.parse(b.item.publishedAt) - Date.parse(a.item.publishedAt))
      : view === 'near'
        ? near
        : ranked;
  const shown = topic === 'all' ? base : base.filter((r) => r.topic === topic);
  const topics: Topic[] = Array.from(new Set<Topic>(ranked.map((r) => r.topic)));

  return (
    <>
      <PageHeader tone="rose" title="News" description="Stories picked for you. Like the ones you enjoy and the feed learns." />
      {items === null && <Loading label="Loading news" />}
      {items !== null && items.length === 0 && (
        <EmptyState title="No news yet">Fresh stories will show up here soon. Check back later.</EmptyState>
      )}
      {items !== null && items.length > 0 && (
        <>
          <div className="news-chips" role="group" aria-label="View">
            <button type="button" className={`news-chip${view === 'you' ? ' is-on' : ''}`} aria-pressed={view === 'you'} onClick={() => setView('you')}>For you</button>
            <button type="button" className={`news-chip${view === 'latest' ? ' is-on' : ''}`} aria-pressed={view === 'latest'} onClick={() => setView('latest')}>Latest</button>
            {near.length > 0 && <button type="button" className={`news-chip${view === 'near' ? ' is-on' : ''}`} aria-pressed={view === 'near'} onClick={() => setView('near')}>Near you</button>}
          </div>
          {topics.length > 1 && (
            <div className="news-chips" role="group" aria-label="Topic">
              <button type="button" className={`news-chip${topic === 'all' ? ' is-on' : ''}`} aria-pressed={topic === 'all'} onClick={() => setTopic('all')}>All topics</button>
              {topics.map((t) => (
                <button key={t} type="button" className={`news-chip${topic === t ? ' is-on' : ''}`} aria-pressed={topic === t} onClick={() => setTopic(t)}>{topicLabels[t]}</button>
              ))}
            </div>
          )}
          <ul className="news-list">
            {shown.map((r, i) => (
              <Fragment key={r.item.id}>
                <li>
                  <NewsCard item={r.item} />
                </li>
                {/* an event slides in after every 4 stories, clearly labelled, so the feed is never only news */}
                {events.length > 0 && (i + 1) % 4 === 0 && (
                  <li>
                    <section className="cross-event" aria-label="An event">
                      <p className="cross-event__label">EVENT</p>
                      <EventCard event={events[(Math.floor((i + 1) / 4) - 1) % events.length]} />
                    </section>
                  </li>
                )}
              </Fragment>
            ))}
          </ul>
          {shown.length === 0 && <p className="text-secondary">Nothing here yet. Try another topic.</p>}
        </>
      )}
    </>
  );
}
