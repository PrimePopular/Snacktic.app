import { Fragment, useCallback, useEffect, useRef, useState } from 'react';
import type { ChangeEvent, FormEvent, ReactNode } from 'react';
import { useAuth } from '../authentication';
import { Button, EmptyState, Loading } from '../../shared/components';
import { PostCard } from './PostCard';
import { createSpreadPost, listSpread, recordSpreadViews, settleSpread, SPREAD_PAGE } from './spreadService';
import type { SpreadPost } from './spreadService';
import './spread.css';

/** The feed: a composer on top, posts newest first. A post counts as seen once it has been on screen for a second. */
export function SpreadFeed({ extras = [] }: { extras?: ReactNode[] }) {
  const { profile } = useAuth();
  const [posts, setPosts] = useState<SpreadPost[] | null>(null);
  const [more, setMore] = useState(false);
  const [error, setError] = useState('');
  const [text, setText] = useState('');
  const [files, setFiles] = useState<File[]>([]);
  const [busy, setBusy] = useState(false);
  const pick = useRef<HTMLInputElement>(null);
  const seen = useRef(new Set<string>());
  const queue = useRef<string[]>([]);

  const load = useCallback(async () => {
    try {
      const first = await listSpread();
      setPosts(first);
      setMore(first.length === SPREAD_PAGE);
      setError('');
    } catch (e) {
      setPosts([]);
      setError(e instanceof Error ? e.message : 'Could not load the feed.');
    }
  }, []);
  useEffect(() => { void settleSpread().then(() => load()); }, [load]);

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
    const next = await listSpread(posts[posts.length - 1].createdAt);
    setPosts([...posts, ...next.filter((n) => !posts.some((p) => p.id === n.id))]);
    setMore(next.length === SPREAD_PAGE);
  }

  function addFiles(e: ChangeEvent<HTMLInputElement>) {
    setFiles([...files, ...Array.from(e.target.files ?? [])].slice(0, 4));
    e.target.value = '';
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!profile) return;
    setBusy(true);
    setError('');
    try {
      await createSpreadPost(profile.id, text, files);
      setText('');
      setFiles([]);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not post.');
    }
    setBusy(false);
  }

  return (
    <div className="sp">
      {profile ? (
        <form className="sp-compose" onSubmit={(e) => void submit(e)}>
          <textarea value={text} maxLength={500} rows={2} placeholder="What's happening on campus?" aria-label="Write a post" onChange={(e) => setText(e.target.value)} />
          {files.length > 0 && (
            <ul className="sp-thumbs">
              {files.map((f, i) => (
                <li key={`${f.name}${i}`}>
                  <img src={URL.createObjectURL(f)} alt="" />
                  <button type="button" aria-label="Remove picture" onClick={() => setFiles(files.filter((_, j) => j !== i))}>×</button>
                </li>
              ))}
            </ul>
          )}
          <div className="sp-compose__row">
            <button type="button" className="sp-btn" onClick={() => pick.current?.click()} disabled={files.length >= 4}>Add picture</button>
            <input ref={pick} type="file" accept="image/*" multiple hidden onChange={addFiles} />
            <span className="sp-count">{500 - text.length}</span>
            <button type="submit" className="sp-btn sp-btn--main" disabled={busy || (text.trim() === '' && files.length === 0)}>{busy ? 'Posting…' : 'Post'}</button>
          </div>
        </form>
      ) : (
        <p className="text-secondary">Sign in to post.</p>
      )}
      {error && <p className="form-error" role="alert">{error}</p>}
      {!posts ? (
        <Loading label="Loading posts" />
      ) : posts.length === 0 ? (
        <EmptyState title="Nothing here yet">Be the first to post something.</EmptyState>
      ) : (
        <>
          <div className="sp-list">
            {posts.map((p, i) => (
              <Fragment key={p.id}>
                <PostCard post={p} onChanged={() => void load()} />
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
    </div>
  );
}
