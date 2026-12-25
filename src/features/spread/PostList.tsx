import { Fragment, useCallback, useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { Button, EmptyState, Loading } from '../../shared/components';
import { PostCard } from './PostCard';
import type { PostActions } from './PostCard';
import { recordSpreadViews, SPREAD_PAGE } from './spreadService';
import type { SpreadPost } from './spreadService';
import './spread.css';

/** Any list of posts: the timeline, one person's page, Snacktic's page. A post counts as seen after a second on screen. */
export function PostList({ load, actions, extras = [], empty, refreshKey = 0 }: {
  load: (before?: string) => Promise<SpreadPost[]>; actions: PostActions; extras?: ReactNode[]; empty: { title: string; text: string }; refreshKey?: number;
}) {
  const [posts, setPosts] = useState<SpreadPost[] | null>(null);
  const [more, setMore] = useState(false);
  const [error, setError] = useState('');
  const seen = useRef(new Set<string>());
  const queue = useRef<string[]>([]);

  const reload = useCallback(async () => {
    try {
      const first = await load();
      setPosts(first);
      setMore(first.length >= SPREAD_PAGE);
      setError('');
    } catch (e) {
      setPosts([]);
      setError(e instanceof Error ? e.message : 'Could not load posts.');
    }
  }, [load]);
  useEffect(() => { void reload(); }, [reload, refreshKey]);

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

  const patch = useCallback((id: string, change: Partial<SpreadPost>) => setPosts((cur) => (cur ? cur.map((x) => (x.id === id ? { ...x, ...change } : x)) : cur)), []);

  async function loadMore() {
    if (!posts || posts.length === 0) return;
    try {
      const next = await load(posts[posts.length - 1].createdAt);
      setPosts([...posts, ...next.filter((n) => !posts.some((p) => p.id === n.id))]);
      setMore(next.length >= SPREAD_PAGE);
    } catch (e) { setError(e instanceof Error ? e.message : 'Could not load more.'); }
  }

  if (!posts) return <Loading label="Loading posts" />;
  return (
    <div className="sp">
      {error && <p className="form-error" role="alert">{error}</p>}
      {posts.length === 0 ? (
        !error && <EmptyState title={empty.title}>{empty.text}</EmptyState>
      ) : (
        <>
          <div className="sp-list">
            {posts.map((p, i) => (
              <Fragment key={p.id}>
                <PostCard post={p} onChanged={() => void reload()} onPatch={patch} {...actions} />
                {extras.length > 0 && (i + 1) % 4 === 0 && <div className="sp-official">{extras[(Math.floor((i + 1) / 4) - 1) % extras.length]}</div>}
              </Fragment>
            ))}
          </div>
          {more && <Button variant="secondary" onClick={() => void loadMore()}>Show more</Button>}
        </>
      )}
    </div>
  );
}
