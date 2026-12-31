import { useEffect, useState } from 'react';
import { POINTS_CHANGED_EVENT } from '../points';
import { useAuth } from '../authentication';
import { shareCard } from '../share/shareCard';
import { toast } from '../../shared/toast';
import { claimPost, contributeToPost, deleteSpreadPost, editSpreadPost, imageUrl, setSpreadShowViews, takeBackContribution, teamDeletePost, toggleRepost, toggleSave } from './spreadService';
import type { SpreadPost } from './spreadService';
import { firstYoutube, parsePost, plainText, RichBody, splitPoll } from './richText';
import { PollBox } from './PollBox';
import { authorPostStyle } from '../styleshop/styleService';
import { youtubeThumb } from '../../shared/video';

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
  return <span className="sp-avatar sp-avatar--official" style={{ width: size, height: size }} aria-hidden="true"><img src="/mascot/hello-s.png" alt="" width={size} height={size} loading="lazy" /></span>;
}
function Official() {
  return (
    <svg className="sp-official-badge" width="16" height="16" viewBox="0 0 24 24" aria-label="Official account" role="img"><circle cx="12" cy="12" r="11" fill="var(--color-orange)" /><path d="m7 12.500 3.200 3.200L17 9" fill="none" stroke="#35231f" strokeWidth="2.600" strokeLinecap="round" strokeLinejoin="round" /></svg>
  );
}

export interface PostActions {
  /** Change one post on screen without reloading the list (used for save and repost taps). */
  onPatch?: (id: string, patch: Partial<SpreadPost>) => void;
  onOpen?: (p: { id: string }) => void;
  onRespond?: (p: SpreadPost) => void;
  onOpenSnacktic?: () => void;
  onOpenPerson?: (userId: string, name: string) => void;
  /** When given, other people's posts get a "Not interested" option. */
  onHide?: (p: SpreadPost) => void;
}
const TIP_KEY = 'snacktic.spread.tipSeen';
/** Only one post menu may be open at a time; opening one tells the others to close. */
const MENU_EVENT = 'snacktic:post-menu';

export function PostCard({ post, onChanged, onPatch, onOpenSnacktic, onOpen, onRespond, onOpenPerson, onHide, big = false }: { post: SpreadPost; onChanged: () => void; big?: boolean } & PostActions) {
  const { status, profile } = useAuth();
  const isTeam = profile?.role === 'admin' || profile?.role === 'owner';
  const guest = status !== 'signed-in';
  const [pst, setPst] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    if (post.official || guest || !post.authorId) { setPst(null); return; }
    void authorPostStyle(post.authorId).then((v) => live && setPst(v && /^pstyle-[a-z]+$/.test(v) ? v.slice(7) : null));
    return () => { live = false; };
  }, [post.authorId, post.official, guest]);
  const [menu, setMenu] = useState(false);
  const [editing, setEditing] = useState(false);
  const poll = splitPoll(post.body);
  const [text, setText] = useState(poll.main);
  const [error, setError] = useState('');
  const [tip, setTip] = useState('');
  const ytUrl = firstYoutube(parsePost(post.body).text);
  const yt = ytUrl ? { url: ytUrl, thumb: youtubeThumb(ytUrl) } : null;

  // Close the menu on scroll, on any tap outside it, on Escape, or when another post's menu opens.
  useEffect(() => {
    if (!menu) return undefined;
    const close = () => setMenu(false);
    const onOther = (e: Event) => { if ((e as CustomEvent).detail !== post.id) close(); };
    const onDown = (e: Event) => { if (!(e.target as HTMLElement).closest('.sp-menu, .sp-dots')) close(); };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') close(); };
    window.addEventListener('scroll', close, { capture: true, passive: true });
    window.addEventListener('touchmove', close, { passive: true });
    window.addEventListener(MENU_EVENT, onOther);
    document.addEventListener('pointerdown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('scroll', close, { capture: true });
      window.removeEventListener('touchmove', close);
      window.removeEventListener(MENU_EVENT, onOther);
      document.removeEventListener('pointerdown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [menu, post.id]);

  function toggleMenu() {
    if (!menu) window.dispatchEvent(new CustomEvent(MENU_EVENT, { detail: post.id }));
    setMenu(!menu);
  }

  async function points<T>(fn: () => Promise<T>, msg = 'Done', after?: (r: T) => void) {
    if (guest) { setError('Create a free account to like, repost, save or reply.'); return; }
    setError('');
    try {
      const r = await fn();
      window.dispatchEvent(new Event(POINTS_CHANGED_EVENT));
      if (after && onPatch) after(r); else onChanged();
      if (msg) toast(msg, 'ok');
    } catch (e) { const m = e instanceof Error ? e.message : 'Something went wrong.'; setError(m); toast(m, 'bad'); }
  }

  async function give() {
    const undo = post.canUndo;
    // Update this one post in place. Reloading the whole list made the page jump after a like.
    await points(() => (undo ? takeBackContribution(post.id) : contributeToPost(post.id)), '', (total) => {
      const diff = total - post.generated;
      onPatch?.(post.id, undo ? { generated: total, myGiven: Math.max(0, post.myGiven + diff), canUndo: false } : { generated: total, myGiven: post.myGiven + diff, canUndo: true });
    });
    let seen = false;
    try { seen = localStorage.getItem(TIP_KEY) === '1'; } catch { /* private mode */ }
    if (!undo && !seen) {
      try { localStorage.setItem(TIP_KEY, '1'); } catch { /* private mode */ }
      setTip("Your points went into this post's pool. The poster collects them later. Post something of your own to earn yours.");
      window.setTimeout(() => setTip(''), 6000);
    }
  }

  async function flip(fn: () => Promise<boolean>, patch: Partial<SpreadPost>) {
    if (guest) { setError('Create a free account to like, repost, save or reply.'); return; }
    setError('');
    const before: Partial<SpreadPost> = {};
    for (const k of Object.keys(patch) as (keyof SpreadPost)[]) (before as Record<string, unknown>)[k] = post[k];
    if (onPatch) onPatch(post.id, patch);
    const say = 'myReposted' in patch ? (patch.myReposted ? 'Reposted to your profile' : 'Repost removed') : 'mySaved' in patch ? (patch.mySaved ? 'Saved' : 'Removed from saved') : 'Done';
    try { await fn(); if (!onPatch) onChanged(); toast(say, 'ok'); } catch (e) { if (onPatch) onPatch(post.id, before); const m = e instanceof Error ? e.message : 'Something went wrong.'; setError(m); toast(m, 'bad'); }
  }

  async function run(fn: () => Promise<void>) {
    setError('');
    try { await fn(); setMenu(false); setEditing(false); onChanged(); } catch (e) { setError(e instanceof Error ? e.message : 'Something went wrong.'); }
  }

  const up = post.orig;
  return (
    <div>
    <article className={`sp-post${big ? ' sp-post--big' : ''}`} data-pst={pst ?? undefined} data-post-id={post.id} onClick={(e) => { if (onOpen && !(e.target as HTMLElement).closest('button, a, textarea, input, .sp-post__foot, .sp-claimrow, .sp-tip, .sp-menu')) onOpen(post); }}>
      {post.official ? (
        <button type="button" className="sp-who" aria-label="Open the Snacktic profile" onClick={onOpenSnacktic}><SnackticAvatar /></button>
      ) : (
        <button type="button" className="sp-who" aria-label={`Open ${post.username}'s profile`} onClick={() => onOpenPerson?.(post.authorId, post.username)}>
          <span className="sp-avatar" aria-hidden="true">
            {post.avatarUrl ? <img src={post.avatarUrl} alt="" loading="lazy" /> : post.username.charAt(0).toUpperCase()}
          </span>
        </button>
      )}
      <div className="sp-post__main">
        <header className="sp-post__head">
          {post.official ? <button type="button" className="sp-name" onClick={onOpenSnacktic}>Snacktic</button> : <button type="button" className="sp-name" onClick={() => onOpenPerson?.(post.authorId, post.username)}>{post.username}</button>}
          {post.official && <Official />}
          <span className="sp-post__time">{ago(post.createdAt)}{post.edited ? ' (edited)' : ''}</span>
          <button type="button" className={`sp-mark${post.mySaved ? ' sp-mark--on' : ''}`} aria-pressed={post.mySaved} aria-label={post.mySaved ? 'Remove from your saved posts' : 'Save this post. Only you can see it.'} onClick={() => void flip(() => toggleSave(post.id), { mySaved: !post.mySaved })}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill={post.mySaved ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M6 3h12v18l-6-4-6 4Z" /></svg>
          </button>
          {(post.mine || isTeam || (onHide && !guest)) && (
            <button type="button" className="sp-dots" aria-label="Post options" aria-expanded={menu} onClick={toggleMenu}>
              <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="5" cy="12" r="2" /><circle cx="12" cy="12" r="2" /><circle cx="19" cy="12" r="2" /></svg>
            </button>
          )}
        </header>
        {(post.mine || isTeam || (onHide && !guest)) && menu && (
          <div className="sp-menu" role="menu">
            {!post.mine && onHide && <button type="button" role="menuitem" onClick={() => { setMenu(false); onHide(post); }}>Not interested in this</button>}
            {post.mine && <button type="button" role="menuitem" onClick={() => { setEditing(true); setMenu(false); }}>Edit</button>}
            {post.mine && <button type="button" role="menuitem" onClick={() => void run(() => setSpreadShowViews(post.id, !post.showViews))}>{post.showViews ? 'Hide views from others' : 'Show views to others'}</button>}
            {isTeam && <button type="button" role="menuitem" onClick={() => { setMenu(false); void navigator.clipboard?.writeText(post.id).then(() => { setTip('Post ID copied'); window.setTimeout(() => setTip(''), 3000); }, () => setTip(post.id)); }}>Copy post ID</button>}
            {!post.mine && isTeam && <button type="button" role="menuitem" className="sp-menu__danger" onClick={() => { if (window.confirm('Delete this post for everyone? Points people gave it go to the Snacktic account.')) void run(async () => { await teamDeletePost(post.id); }); }}>Delete (team)</button>}
            {post.mine && <button type="button" role="menuitem" className="sp-menu__danger" onClick={() => { if (window.confirm('Delete this post?')) void run(() => deleteSpreadPost(post.id)); }}>Delete</button>}
          </div>
        )}
        {editing ? (
          <div className="sp-edit">
            <textarea value={text} maxLength={500 - poll.block.length} onChange={(e) => setText(e.target.value)} rows={3} aria-label="Edit your post" />
            <div className="sp-edit__row">
              <button type="button" className="sp-btn sp-btn--main" onClick={() => void run(() => editSpreadPost(post.id, text + poll.block))}>Save</button>
              <button type="button" className="sp-btn" onClick={() => { setEditing(false); setText(poll.main); }}>Cancel</button>
            </div>
          </div>
        ) : (
          post.body && <RichBody body={post.body} hasPictures={post.images.length > 0} />
        )}
        {!editing && poll.options.length >= 2 && <PollBox postId={post.id} options={poll.options} canVote={!post.mine} guest={guest} />}
        {yt && yt.thumb && post.images.length === 0 && (
          <a className="sp-yt" href={yt.url} target="_blank" rel="noopener noreferrer" aria-label="Watch the video on YouTube">
            <img src={yt.thumb} alt="" loading="lazy" decoding="async" />
            <span className="sp-yt__play" aria-hidden="true">▶</span>
          </a>
        )}
        {post.images.length > 0 && (
          <div className={`sp-pics ${post.images.length === 1 ? `sp-pics--1 sp-pics--${parsePost(post.body).align}` : 'sp-pics--strip'}`}>
            {post.images.map((p) => <img key={p} src={imageUrl(p)} alt="" loading="lazy" decoding="async" />)}
          </div>
        )}
        {up && (
          up.gone ? (
            <p className="sp-qbox sp-qbox--gone text-secondary">The post this answers is no longer available.</p>
          ) : (
            <div className="sp-qbox" role="button" tabIndex={0} aria-label={`The post ${up.username} made, which this answers`} onClick={() => onOpen?.({ id: up.id })} onKeyDown={(e) => { if (e.key === 'Enter') onOpen?.({ id: up.id }); }}>
              <div className="sp-qbox__head">
                {up.official ? <SnackticAvatar /> : <span className="sp-avatar sp-avatar--tiny" aria-hidden="true">{up.avatarUrl ? <img src={up.avatarUrl} alt="" loading="lazy" /> : up.username.charAt(0).toUpperCase()}</span>}
                <strong>{up.username}</strong>{up.official && <Official />}
              </div>
              {up.body && <p>{plainText(up.body)}</p>}
              {!up.body && up.images.length > 0 && <p className="text-secondary">Picture</p>}
              {up.images.length > 0 && up.body && <img className="sp-qbox__pic" src={imageUrl(up.images[0])} alt="" loading="lazy" decoding="async" />}
            </div>
          )
        )}
        {error && <p className="form-error" role="alert">{error}</p>}
        {tip && <p className="sp-tip" role="status">{tip}</p>}
        <footer className="sp-post__foot">
          <button type="button" className="sp-act sp-act--reply" aria-label={`Respond. ${post.replyCount} responses.`} onClick={() => { if (guest) setError('Create a free account to like, repost, save or reply.'); else onRespond?.(post); }}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M21 12a8 8 0 0 1-11.600 7.100L3 20.500l1.500-5.200A8 8 0 1 1 21 12Z" /></svg>
            {post.replyCount > 0 ? nice(post.replyCount) : ''}
          </button>
          <button type="button" className={`sp-act sp-act--repost${post.myReposted ? ' sp-act--rt' : ''}`} aria-pressed={post.myReposted} aria-label={post.myReposted ? `Undo repost. Reposted ${post.repostCount} times.` : `Repost to your profile. Reposted ${post.repostCount} times.`} onClick={() => void flip(() => toggleRepost(post.id), { myReposted: !post.myReposted, repostCount: Math.max(0, post.repostCount + (post.myReposted ? -1 : 1)) })}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m17 2 4 4-4 4" /><path d="M3 11V9a3 3 0 0 1 3-3h15" /><path d="m7 22-4-4 4-4" /><path d="M21 13v2a3 3 0 0 1-3 3H3" /></svg>
            {post.repostCount > 0 ? nice(post.repostCount) : ''}
          </button>
            <button
              type="button"
              className={`sp-act sp-act--give${post.myGiven > 0 ? ' sp-act--on' : ''}`}
              disabled={post.myGiven > 0 && !post.canUndo}
              aria-pressed={post.myGiven > 0}
              aria-label={post.canUndo ? `Take back your points. This post has ${post.generated}.` : post.myGiven > 0 ? `You gave to this post. It has ${post.generated}.` : `Give points. This post has ${post.generated}.`}
              onClick={() => void give()}
            >
              <Heart filled={post.myGiven > 0} />{post.generated > 0 ? nice(post.generated) : ''}
            </button>
          <button type="button" className="sp-act" aria-label="Share this post outside Snacktic" onClick={() => void shareCard({ kind: 'Post', title: post.body ? plainText(post.body).slice(0, 120) : `A post by ${post.username}`, body: plainText(post.body), imageUrl: post.images[0] ? imageUrl(post.images[0]) : null, author: { name: post.official ? 'Snacktic' : post.username, avatarUrl: post.official ? null : post.avatarUrl, official: post.official }, quote: up && !up.gone ? { name: up.official ? 'Snacktic' : up.username, body: plainText(up.body), imageUrl: up.images[0] ? imageUrl(up.images[0]) : null, avatarUrl: up.official ? null : up.avatarUrl } : undefined }, post.body ? `${plainText(post.body).slice(0, 200)}${plainText(post.body).length > 200 ? '…' : ''}` : `A post by ${post.username} on Snacktic`).then((r) => { if (r === 'copied') setTip('Link copied'); if (r === 'failed') setError("Couldn't share"); })}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 3v12M7 8l5-5 5 5" /><path d="M5 14v5a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-5" /></svg>
          </button>
          {post.views !== null ? (
            <span className="sp-act sp-act--static" title="Views" aria-label={`${post.views} views`}>
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 20V11M12 20V4M19 20v-6" /></svg>
              {nice(post.views)}
            </span>
          ) : <span className="sp-act sp-act--static" aria-hidden="true" />}
        </footer>
        {post.mine && ((post.claimOpen && post.claimAmount > 0) || post.claimed) && (
          <div className="sp-claimrow">
            {post.claimOpen && post.claimAmount > 0 && <button type="button" className="sp-claim" onClick={() => void points(() => claimPost(post.id), 'Points claimed')}>Claim {post.claimAmount} points</button>}
            {post.claimed && <span className="sp-claimed">Claimed</span>}
          </div>
        )}
      </div>
    </article>
    </div>
  );
}
