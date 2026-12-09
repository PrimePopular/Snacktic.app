import { useState } from 'react';
import { shareContent } from '../feed/share';
import { isSaved, recordTopic, toggleSaved } from '../recommendations';
import { playTap } from '../../services/sound';
import { safeLink } from '../../shared/url';
import type { NewsItem } from './news.types';
import { sourceLabels } from './news.types';
import { newsTopic, topicLabels } from './topics';
import './news.css';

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
  const video = item.source === 'youtube' ? youtubeId(item.url) : null;
  const [liked, setLiked] = useState(() => isSaved('news', item.id));
  const [playing, setPlaying] = useState(false);
  const [note, setNote] = useState('');

  function like() {
    playTap();
    const now = toggleSaved('news', item.id);
    setLiked(now);
    if (now) recordTopic(topic, 4);
  }

  async function share() {
    const result = await shareContent(item.title, link ?? item.title);
    if (result === 'copied') setNote('Link copied');
    if (result === 'failed') setNote("Couldn't share");
    window.setTimeout(() => setNote(''), 2500);
  }

  return (
    <article className="news-card news-card--feed">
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
          <span className="news-card__sticker">{topicLabels[topic]}</span>
          <span className="news-card__date">{when.format(new Date(item.publishedAt))}</span>
        </div>
        <h3>{item.title}</h3>
        {item.summary && <p className="text-secondary news-card__summary">{item.summary}</p>}
        <p className="text-small">{item.sourceName || sourceLabels[item.source]}</p>
        <div className="news-card__actions">
          <button type="button" className={`news-like${liked ? ' is-on' : ''}`} aria-pressed={liked} onClick={like}>
            <span aria-hidden="true">{liked ? '♥' : '♡'}</span> {liked ? 'Liked' : 'Like'}
          </button>
          <button type="button" className="news-like" onClick={() => void share()}>Share</button>
          {link && (
            <a className="news-read" href={link} target="_blank" rel="noopener noreferrer" onClick={() => recordTopic(topic, 2)}>
              {video ? 'Open on YouTube' : 'Read at the source'}
            </a>
          )}
        </div>
        {note && <p className="text-small" role="status">{note}</p>}
      </div>
    </article>
  );
}
