import { Fragment, useCallback, useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { EmptyState, Loading } from '../../shared/components';
import { PostCard } from './PostCard';
import type { PostActions } from './PostCard';
import { recordSpreadViews, SPREAD_PAGE } from './spreadService';
import type { SpreadPost } from './spreadService';
import './spread.css';

/** Any list of posts: the timeline, one person's page, Snacktic's page. A post counts as seen after a second on screen. */
/** The feed is ranked by interest inside each page, so the next page starts after the OLDEST post shown, not the last one. */
const oldest = (list: SpreadPost[]): string => list.reduce((a, p) => (new Date(p.createdAt) < new Date(a) ? p.createdAt : a), list[0].createdAt);

export function PostList({ load, actions, extras = [], empty, refreshKey = 0, resurface, every = 4 }: {
  load: (before?: string) => Promise<SpreadPost[]>; actions: PostActions; extras?: ReactNode[]; empty: { title: string; text: string }; refreshKey?: number;
  resurface?: () => Promise<SpreadPost[]>; every?: number;
}) {
  const [posts, setPosts] = useState<SpreadPost[] | null>(null);
  const [more, setMore] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const old = useRef<SpreadPost[] | null>(null);
  const cursor = useRef<string | undefined>(undefined);
  const sentinel = useRef<HTMLDivElement | null>(null);
  const seen = useRef(new Set<string>());
  const queue = useRef<string[]>([]);

  const reload = useCallback(async () => {
    try {
      const first = await load();
      cursor.current = first.length ? oldest(first) : undefined;
      let shown = first;
      if (resurface) {
        // fetched once per visit so a refresh after a give keeps the same order
        if (!old.current) old.current = await resurface();
        const fresh = old.current.filter((o) => !first.some((f) => f.id === o.id));
        shown = [...first];
        fresh.slice(0, 4).forEach((o, k) => { const at = Math.min(3 + k * 3 + k, shown.length); shown.splice(at, 0, o); });
      }
      setPosts(shown);
      setMore(first.length >= SPREAD_PAGE);
      setError('');
    } catch (e) {
      setPosts([]);
      setError(e instanceof Error ? e.message : 'Could not load posts.');
    }
  }, [load, resurface]);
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

  const loadMore = useCallback(async () => {
    if (busy || !more || !cursor.current) return;
    setBusy(true);
    try {
      const next = await load(cursor.current);
      if (next.length) cursor.current = oldest(next);
      setPosts((cur) => (cur ? [...cur, ...next.filter((n) => !cur.some((p) => p.id === n.id))] : cur));
      setMore(next.length >= SPREAD_PAGE);
    } catch (e) { setError(e instanceof Error ? e.message : 'Could not load more.'); setMore(false); }
    setBusy(false);
  }, [busy, more, load]);

  useEffect(() => {
    const el = sentinel.current;
    if (!el || !more) return undefined;
    const io = new IntersectionObserver((en) => { if (en[0]?.isIntersecting) void loadMore(); }, { rootMargin: '1200px 0px' });
    io.observe(el);
    return () => io.disconnect();
  }, [more, loadMore, posts]);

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
                {extras.length > 0 && (i + 1) % every === 0 && <div className="sp-official">{extras[(Math.floor((i + 1) / every) - 1) % extras.length]}</div>}
              </Fragment>
            ))}
          </div>
          {more ? <div ref={sentinel} className="sp-more" aria-hidden="true">{busy ? 'Loading…' : ''}</div> : <p className="sp-end">You're all caught up.</p>}
        </>
      )}
    </div>
  );
}
