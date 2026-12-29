import { useState } from 'react';
import type { MouseEvent } from 'react';
import { HeartIcon, ShareIcon } from '../feed';
import { shareCard } from '../share';
import { isSaved, recordTopic, rememberSavedNews, toggleSaved } from '../recommendations';
import { navigate } from '../../core/router';
import { heartPop } from '../feed/heartPop';
import { safeLink } from '../../shared/url';
import type { NewsItem } from './news.types';
import { sourceLabels } from './news.types';
import { useAuth } from '../authentication';
import { syncNewsLike } from './newsService';
import { newsTopic } from './topics';
import './news.css';
import { trackOpen } from '../badges/badgeService';

const when = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });

function youtubeId(url: string): string | null {
  try {
    const u = new URL(url);
    if (u.hostname.endsWith('youtube.com')) return u.searchParams.get('v');
    if (u.hostname === 'youtu.be') return u.pathname.slice(1) || null;
  } catch {
    /* not a link */
  }
  return null;
}

/**
 * One story: picture, headline, source and a short summary. A YouTube story plays right here; an article opens at its site (most news
 * sites do not allow being shown inside another app, and copying articles is not allowed). The heart teaches the feed what you like.
 */
export function NewsCard({ item }: { item: NewsItem }) {
  const link = safeLink(item.url);
  const topic = newsTopic(item);
  const { profile } = useAuth();
  const video = item.source === 'youtube' ? youtubeId(item.url) : null;
  const [liked, setLiked] = useState(() => isSaved('news', item.id));
  const [playing, setPlaying] = useState(false);
  const [note, setNote] = useState('');

  function like() {
    const now = toggleSaved('news', item.id);
    rememberSavedNews(item, now);
    setLiked(now);
    heartPop(now);
    if (now) recordTopic(topic, 4);
    if (profile?.id) void syncNewsLike(item.id, profile.id, now);
  }

  async function share() {
    const result = await shareCard({ kind: 'News', title: item.title, lines: [item.sourceName || sourceLabels[item.source]].filter(Boolean), imageUrl: item.imageUrl }, `${item.title}${link ? `\n${link}` : ''}`, link ?? undefined);
    if (result === 'copied') setNote('Link copied');
    if (result === 'failed') setNote("Couldn't share");
    window.setTimeout(() => setNote(''), 2500);
  }

  /** The whole card opens the story at its source. Buttons, the video and the title link do their own thing. */
  function openSource(e: MouseEvent<HTMLElement>) {
    if (!link || (e.target as HTMLElement).closest('a, button, iframe')) return;
    recordTopic(topic, 2);
    trackOpen('news', item.id);
    window.open(link, '_blank', 'noopener,noreferrer');
  }

  return (
    <article className="news-card news-card--feed news-card--tap" onClick={openSource}>
      {video && playing ? (
        <div className="news-card__video">
          <iframe src={`https://www.youtube-nocookie.com/embed/${encodeURIComponent(video)}?autoplay=1&rel=0`} title={item.title} allow="autoplay; encrypted-media; picture-in-picture" allowFullScreen />
        </div>
      ) : item.imageUrl ? (
        <div className="news-card__media">
          <img src={item.imageUrl} alt="" loading="lazy" decoding="async" referrerPolicy="no-referrer" />
          {video && (
            <button type="button" className="news-card__play" aria-label={`Play ${item.title}`} onClick={() => { setPlaying(true); recordTopic(topic, 2); }}>
              <span aria-hidden="true">▶</span>
            </button>
          )}
        </div>
      ) : null}
      <div className="news-card__body">
        <div className="news-card__meta">
          <span className="news-card__sticker">News update</span>
          <span className="news-card__date">{when.format(new Date(item.publishedAt))}</span>
        </div>
        <h3>
          {link ? (
            <a href={link} target="_blank" rel="noopener noreferrer" className="news-card__title" onClick={() => recordTopic(topic, 2)}>{item.title}</a>
          ) : (
            item.title
          )}
        </h3>
        {item.summary && <p className="text-secondary news-card__summary">{item.summary}</p>}
        <div className="feed-card__row">
          <span className="feed-card__source">
            <span className="feed-card__avatar" aria-hidden="true">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="var(--color-orange)"><circle cx="12" cy="12" r="9" /></svg>
            </span>
            <span>{item.sourceName || sourceLabels[item.source]}</span>
          </span>
          <span className="feed-card__status" role="status">{note}</span>
          <span className="feed-card__actions">
            <button type="button" className="icon-button" aria-pressed={liked} aria-label={liked ? `Unlike ${item.title}` : `Like ${item.title}`} onClick={like}>
              <HeartIcon filled={liked} />
            </button>
            <button type="button" className="icon-button" aria-label={`Share ${item.title}`} onClick={() => void share()}>
              <ShareIcon />
            </button>
          </span>
        </div>
      </div>
    </article>
  );
}

/** One compact line of a news update: small picture, headline, source. Tap anywhere to read it at the source. */
function NewsRow({ item }: { item: NewsItem }) {
  const link = safeLink(item.url);
  const topic = newsTopic(item);
  const { profile } = useAuth();
  const [liked, setLiked] = useState(() => isSaved('news', item.id));

  function like() {
    const now = toggleSaved('news', item.id);
    rememberSavedNews(item, now);
    setLiked(now);
    heartPop(now);
    if (now) recordTopic(topic, 4);
    if (profile?.id) void syncNewsLike(item.id, profile.id, now);
  }

  return (
    <li className="news-row">
      <a className="news-row__open" href={link ?? undefined} target="_blank" rel="noopener noreferrer" onClick={() => recordTopic(topic, 2)}>
        {item.imageUrl ? <img className="news-row__pic" src={item.imageUrl} alt="" loading="lazy" decoding="async" referrerPolicy="no-referrer" /> : <span className="news-row__pic news-row__pic--none" aria-hidden="true" />}
        <span className="news-row__text">
          <span className="news-row__title">{item.title}</span>
          <span className="news-row__src">{item.sourceName || sourceLabels[item.source]}</span>
        </span>
      </a>
      <button type="button" className="icon-button" aria-pressed={liked} aria-label={liked ? `Unlike ${item.title}` : `Like ${item.title}`} onClick={like}>
        <HeartIcon filled={liked} />
      </button>
    </li>
  );
}

/** A small, quiet "News update" block for the Home feed. It is clearly not an event, shows only a couple of stories, and leads to the News page. */
export function NewsUpdate({ items }: { items: NewsItem[] }) {
  return (
    <section className="news-update" aria-label="News update">
      <header className="news-update__head">
        <span className="news-update__label">News update</span>
        <a className="news-update__all" href="/news" onClick={(e) => { e.preventDefault(); navigate('/news'); }}>See all news →</a>
      </header>
      <ul className="news-update__list">
        {items.map((item) => (
          <NewsRow key={item.id} item={item} />
        ))}
      </ul>
    </section>
  );
}
