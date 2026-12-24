import { Fragment, useCallback, useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { useAuth } from '../authentication';
import { Button, EmptyState, Loading } from '../../shared/components';
import { PostCard } from './PostCard';
import { Composer } from './Composer';
import { getSnackticProfile, listSpread, recordSpreadViews, settleSpread, SPREAD_PAGE } from './spreadService';
import type { SpreadPost } from './spreadService';
import './spread.css';

/** The feed: a composer on top, posts newest first. A post counts as seen once it has been on screen for a second. */
export function SpreadFeed({ extras = [], official = false, onOpenSnacktic }: { extras?: ReactNode[]; official?: boolean; onOpenSnacktic?: () => void }) {
  const { profile } = useAuth();
  const [posts, setPosts] = useState<SpreadPost[] | null>(null);
  const [more, setMore] = useState(false);
  const [error, setError] = useState('');
  const [writing, setWriting] = useState(false);
  const [canAsSnacktic, setCanAsSnacktic] = useState(false);
  const [hideFab, setHideFab] = useState(false);
  const [repost, setRepost] = useState<SpreadPost | null>(null);
  const seen = useRef(new Set<string>());
  const queue = useRef<string[]>([]);

  const load = useCallback(async () => {
    try {
      const first = await listSpread(undefined, official);
      setPosts(first);
      setMore(first.length === SPREAD_PAGE);
      setError('');
    } catch (e) {
      setPosts([]);
      setError(e instanceof Error ? e.message : 'Could not load the feed.');
    }
  }, [official]);
  useEffect(() => { void settleSpread().then(() => load()); }, [load]);
  useEffect(() => { if (!official) void getSnackticProfile().then((i) => setCanAsSnacktic(i.canPost)); }, [official]);

  // The + button hides while you scroll down and comes back when you scroll up, like X.
  useEffect(() => {
    let last = window.scrollY;
    const on = () => {
      const y = window.scrollY;
      if (Math.abs(y - last) < 8) return;
      setHideFab(y > last && y > 120);
      last = y;
    };
    window.addEventListener('scroll', on, { passive: true });
    return () => window.removeEventListener('scroll', on);
  }, []);

  // Count views: watch each card, send them in small batches.
  useEffect(() => {
    if (!posts) return undefined;
    const timers = new Map<Element, number>();
    const flush = () => { const ids = queue.current.splice(0); if (ids.length) void recordSpreadViews(ids); };
    const io = new IntersectionObserver((entries) => {
      for (const en of entries) {
        const id = (en.target as HTMLElement).dataset.postId;
        if (!id) continue;
        if (en.isIntersecting && !seen.current.has(id)) {
          timers.set(en.target, window.setTimeout(() => { seen.current.add(id); queue.current.push(id); if (queue.current.length >= 5) flush(); }, 1000));
        } else {
          const t = timers.get(en.target);
          if (t) { window.clearTimeout(t); timers.delete(en.target); }
        }
      }
    }, { threshold: 0.6 });
    document.querySelectorAll('.sp-post').forEach((el) => io.observe(el));
    const tick = window.setInterval(flush, 5000);
    return () => { io.disconnect(); window.clearInterval(tick); timers.forEach((t) => window.clearTimeout(t)); flush(); };
  }, [posts]);

  async function loadMore() {
    if (!posts || posts.length === 0) return;
    const next = await listSpread(posts[posts.length - 1].createdAt, official);
    setPosts([...posts, ...next.filter((n) => !posts.some((p) => p.id === n.id))]);
    setMore(next.length === SPREAD_PAGE);
  }

  return (
    <div className="sp">
      {error && <p className="form-error" role="alert">{error}</p>}
      {!posts ? (
        <Loading label="Loading posts" />
      ) : posts.length === 0 ? (
        <EmptyState title="Nothing here yet">{official ? 'Snacktic has not posted yet.' : 'Tap + to post the first one.'}</EmptyState>
      ) : (
        <>
          <div className="sp-list">
            {posts.map((p, i) => (
              <Fragment key={p.id}>
                <PostCard post={p} onChanged={() => void load()} onOpenSnacktic={onOpenSnacktic} onRepost={(x) => setRepost(x)} />
                {/* a post from Snacktic after every 4 student posts */}
                {extras.length > 0 && (i + 1) % 4 === 0 && (
                  <div className="sp-official">{extras[(Math.floor((i + 1) / 4) - 1) % extras.length]}</div>
                )}
              </Fragment>
            ))}
          </div>
          {more && <Button variant="secondary" onClick={() => void loadMore()}>Show more</Button>}
        </>
      )}
      {profile && !official && (
        <button type="button" className={`sp-fab${hideFab ? ' sp-fab--away' : ''}`} aria-label="Write a post" onClick={() => setWriting(true)}>
          <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.600" strokeLinecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg>
        </button>
      )}
      {(writing || repost) && profile && (
        <Composer
          userId={profile.id}
          name={profile.username || 'Student'}
          avatarUrl={null}
          canPostAsSnacktic={canAsSnacktic}
          repost={repost}
          onClose={() => { setWriting(false); setRepost(null); }}
          onPosted={() => { setWriting(false); setRepost(null); void load(); }}
        />
      )}
    </div>
  );
}
