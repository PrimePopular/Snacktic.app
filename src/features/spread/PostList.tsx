import { Fragment, useCallback, useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { EmptyState } from '../../shared/components';
import { toast } from '../../shared/toast';
import { PostCard } from './PostCard';
import type { PostActions } from './PostCard';
import { hideFeedPost, recordSpreadViews, sendFeedSignals, SPREAD_PAGE } from './spreadService';
import type { FeedSignal, SpreadPost } from './spreadService';
import './spread.css';

/** Any list of posts: the timeline, one person's page, Snacktic's page. A post counts as seen after a second on screen. */
/** The feed is ranked by interest inside each page, so the next page starts after the OLDEST post shown, not the last one. */
const oldest = (list: SpreadPost[]): string => list.reduce((a, p) => (new Date(p.createdAt) < new Date(a) ? p.createdAt : a), list[0].createdAt);

/** Grey placeholder posts while the first page loads, so the screen keeps its shape. */
function Skeleton() {
  return (
    <div className="sp" role="status" aria-busy="true" aria-label="Loading posts">
      <div className="sp-list">
        {[0, 1, 2].map((i) => (
          <div key={i} className="sp-skel" aria-hidden="true">
            <span className="sp-skel__dot" />
            <span className="sp-skel__line sp-skel__line--s" />
            <span className="sp-skel__line" />
            <span className="sp-skel__line sp-skel__line--m" />
          </div>
        ))}
      </div>
    </div>
  );
}

/**
 * `track` is for the main Feed: it tells the Feed what the person reads (4 seconds or more on screen), scrolls past (under 0.7 s), opens, and
 * hides ("Not interested"), so the next posts fit them better. See supabase/105_feed_brain.sql.
 */
export function PostList({ load, actions, extras = [], empty, refreshKey = 0, resurface, every = 4, track = false }: {
  load: (before?: string) => Promise<SpreadPost[]>; actions: PostActions; extras?: ReactNode[]; empty: { title: string; text: string }; refreshKey?: number;
  resurface?: () => Promise<SpreadPost[]>; every?: number; track?: boolean;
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
  const signals = useRef<FeedSignal[]>([]);
  const told = useRef(new Set<string>());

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
        fresh.slice(0, 6).forEach((o, k) => { const at = Math.min(2 + k * 4, shown.length); shown.splice(at, 0, o); });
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

  // What the person reads or scrolls past. A post must be 60% on screen; under 0.7 s = scrolled past, 4 to 60 s = read.
  useEffect(() => {
    if (!track || !posts) return undefined;
    const since = new Map<string, number>();
    const flush = () => { const batch = signals.current.splice(0); if (batch.length) void sendFeedSignals(batch); };
    const tell = (id: string, kind: FeedSignal['kind']) => {
      const key = `${kind}:${id}`;
      if (told.current.has(key)) return;
      told.current.add(key);
      signals.current.push({ post: id, kind });
      if (signals.current.length >= 10) flush();
    };
    const leave = (id: string, scrolledAway = true) => {
      const t = since.get(id);
      if (t === undefined) return;
      since.delete(id);
      const ms = Date.now() - t;
      if (ms < 700) { if (scrolledAway) tell(id, 'skip'); } else if (ms >= 4000 && ms <= 60000) tell(id, 'read');
    };
    const io = new IntersectionObserver((entries) => {
      for (const en of entries) {
        const id = (en.target as HTMLElement).dataset.postId;
        if (!id) continue;
        if (en.isIntersecting) { if (!since.has(id)) since.set(id, Date.now()); } else leave(id);
      }
    }, { threshold: 0.6 });
    document.querySelectorAll('.sp-post').forEach((el) => io.observe(el));
    const onHidden = () => { if (document.hidden) { [...since.keys()].forEach((id) => leave(id, false)); flush(); } };
    document.addEventListener('visibilitychange', onHidden);
    const tick = window.setInterval(flush, 8000);
    return () => { io.disconnect(); document.removeEventListener('visibilitychange', onHidden); window.clearInterval(tick); [...since.keys()].forEach((id) => leave(id, false)); flush(); };
  }, [posts, track]);

  const patch = useCallback((id: string, change: Partial<SpreadPost>) => setPosts((cur) => (cur ? cur.map((x) => (x.id === id ? { ...x, ...change } : x)) : cur)), []);

  const hide = useCallback((p: SpreadPost) => {
    setPosts((cur) => (cur ? cur.filter((x) => x.id !== p.id) : cur));
    hideFeedPost(p.id).then(() => toast('Got it. You will see less like this.', 'ok')).catch(() => toast('Could not save that. Try again.', 'bad'));
  }, []);
  const withTracking: PostActions = track
    ? { ...actions, onHide: hide, onOpen: actions.onOpen ? (p) => { if (!told.current.has(`open:${p.id}`)) { told.current.add(`open:${p.id}`); void sendFeedSignals([{ post: p.id, kind: 'open' }]); } actions.onOpen?.(p); } : undefined }
    : actions;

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

  if (!posts) return <Skeleton />;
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
                <PostCard post={p} onChanged={() => void reload()} onPatch={patch} {...withTracking} />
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
