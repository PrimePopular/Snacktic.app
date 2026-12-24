import { useState } from 'react';
import { POINTS_CHANGED_EVENT } from '../points';
import { claimPost, contributeToPost, deleteSpreadPost, editSpreadPost, imageUrl, setSpreadShowViews, takeBackContribution } from './spreadService';
import type { SpreadPost } from './spreadService';

/** "5m", "3h", "2d", or a date for older posts. */
function ago(iso: string): string {
  const s = Math.max(1, Math.round((Date.now() - new Date(iso).getTime()) / 1000));
  if (s < 60) return 'now';
  if (s < 3600) return `${Math.floor(s / 60)}m`;
  if (s < 86400) return `${Math.floor(s / 3600)}h`;
  if (s < 7 * 86400) return `${Math.floor(s / 86400)}d`;
  return new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
}
const nice = (n: number) => (n >= 1000 ? `${(n / 1000).toFixed(n >= 10000 ? 0 : 1)}K` : String(n));

function Heart({ filled }: { filled?: boolean }) {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill={filled ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 20.500s-7.500-4.600-9.200-9.300C1.700 8 3.400 4.800 6.700 4.600c2-.1 3.600 1 5.300 3 1.700-2 3.300-3.100 5.300-3 3.300.2 5 3.400 3.900 6.600-1.700 4.700-9.200 9.300-9.200 9.300Z" /></svg>
  );
}

/** The mascot as the Snacktic avatar. */
export function SnackticAvatar({ size = 44 }: { size?: number }) {
  return <span className="sp-avatar sp-avatar--official" style={{ width: size, height: size }} aria-hidden="true"><img src="/mascot/hello.png" alt="" width={size} height={size} loading="lazy" /></span>;
}
function Official() {
  return (
    <svg className="sp-official-badge" width="16" height="16" viewBox="0 0 24 24" aria-label="Official account" role="img"><circle cx="12" cy="12" r="11" fill="var(--color-orange)" /><path d="m7 12.500 3.200 3.200L17 9" fill="none" stroke="#35231f" strokeWidth="2.600" strokeLinecap="round" strokeLinejoin="round" /></svg>
  );
}

export function PostCard({ post, onChanged, onOpenSnacktic }: { post: SpreadPost; onChanged: () => void; onOpenSnacktic?: () => void }) {
  const [menu, setMenu] = useState(false);
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(post.body);
  const [error, setError] = useState('');

  async function points(fn: () => Promise<unknown>) {
    setError('');
    try { await fn(); window.dispatchEvent(new Event(POINTS_CHANGED_EVENT)); onChanged(); } catch (e) { setError(e instanceof Error ? e.message : 'Something went wrong.'); }
  }

  async function run(fn: () => Promise<void>) {
    setError('');
    try { await fn(); setMenu(false); setEditing(false); onChanged(); } catch (e) { setError(e instanceof Error ? e.message : 'Something went wrong.'); }
  }

  return (
    <article className="sp-post" data-post-id={post.id}>
      {post.official ? (
        <button type="button" className="sp-who" aria-label="Open the Snacktic profile" onClick={onOpenSnacktic}><SnackticAvatar /></button>
      ) : (
        <span className="sp-avatar" aria-hidden="true">
          {post.avatarUrl ? <img src={post.avatarUrl} alt="" loading="lazy" /> : post.username.charAt(0).toUpperCase()}
        </span>
      )}
      <div className="sp-post__main">
        <header className="sp-post__head">
          {post.official ? <button type="button" className="sp-name" onClick={onOpenSnacktic}>Snacktic</button> : <strong>{post.username}</strong>}
          {post.official && <Official />}
          <span className="sp-post__time">{ago(post.createdAt)}{post.edited ? ' (edited)' : ''}</span>
          {post.mine && (
            <button type="button" className="sp-dots" aria-label="Post options" aria-expanded={menu} onClick={() => setMenu(!menu)}>
              <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="5" cy="12" r="2" /><circle cx="12" cy="12" r="2" /><circle cx="19" cy="12" r="2" /></svg>
            </button>
          )}
        </header>
        {menu && post.mine && (
          <div className="sp-menu" role="menu">
            <button type="button" role="menuitem" onClick={() => { setEditing(true); setMenu(false); }}>Edit</button>
            <button type="button" role="menuitem" onClick={() => void run(() => setSpreadShowViews(post.id, !post.showViews))}>{post.showViews ? 'Hide views from others' : 'Show views to others'}</button>
            <button type="button" role="menuitem" className="sp-menu__danger" onClick={() => { if (window.confirm('Delete this post?')) void run(() => deleteSpreadPost(post.id)); }}>Delete</button>
          </div>
        )}
        {editing ? (
          <div className="sp-edit">
            <textarea value={text} maxLength={500} onChange={(e) => setText(e.target.value)} rows={3} aria-label="Edit your post" />
            <div className="sp-edit__row">
              <button type="button" className="sp-btn sp-btn--main" onClick={() => void run(() => editSpreadPost(post.id, text))}>Save</button>
              <button type="button" className="sp-btn" onClick={() => { setEditing(false); setText(post.body); }}>Cancel</button>
            </div>
          </div>
        ) : (
          post.body && <p className="sp-post__body">{post.body}</p>
        )}
        {post.images.length > 0 && (
          <div className={`sp-pics sp-pics--${Math.min(post.images.length, 4)}`}>
            {post.images.map((p) => <img key={p} src={imageUrl(p)} alt="" loading="lazy" />)}
          </div>
        )}
        {error && <p className="form-error" role="alert">{error}</p>}
        <footer className="sp-post__foot">
          {post.mine ? (
            <span className="sp-act sp-act--static" title="Points this post has received"><Heart />{nice(post.generated)}</span>
          ) : (
            <button
              type="button"
              className={`sp-act sp-act--give${post.myGiven > 0 ? ' sp-act--on' : ''}`}
              disabled={post.myGiven > 0 && !post.canUndo}
              aria-pressed={post.myGiven > 0}
              aria-label={post.canUndo ? `Take back your points. This post has ${post.generated}.` : post.myGiven > 0 ? `You gave to this post. It has ${post.generated}.` : `Give points. This post has ${post.generated}.`}
              onClick={() => void points(() => (post.canUndo ? takeBackContribution(post.id) : contributeToPost(post.id)))}
            >
              <Heart filled={post.myGiven > 0} />{nice(post.generated)}
            </button>
          )}
          {post.views !== null && (
            <span className="sp-act sp-act--static" title="Views">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 20V11M12 20V4M19 20v-6" /></svg>
              {nice(post.views)}
              {post.mine && !post.showViews && <em> only you</em>}
            </span>
          )}
          {post.mine && post.claimOpen && post.claimAmount > 0 && (
            <button type="button" className="sp-claim" onClick={() => void points(() => claimPost(post.id))}>Claim {post.claimAmount}</button>
          )}
          {post.mine && post.claimed && <span className="sp-claimed">Claimed</span>}
        </footer>
      </div>
    </article>
  );
}
