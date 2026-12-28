import { useCallback, useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { Link } from '../../core/router';
import { EmptyState, Loading, Logo } from '../../shared/components';
import { useAuth } from '../authentication';
import { useMyLook } from '../../pages/profile/profileLook';
import { Composer } from './Composer';
import { PersonHeader, OfficialHeader } from './PersonHeader';
import { useMixCards } from './MixCards';
import { PostList } from './PostList';
import { ThreadView } from './ThreadView';
import type { PostActions } from './PostCard';
import { EventCard, listGoingEvents } from '../events';
import type { EventItem } from '../events';
import { getSnackticProfile, listResurface, listSpread, listUserPosts, settleSpread } from './spreadService';
import type { SpreadPost, UserKind } from './spreadService';
import './spread.css';

type View = { k: 'feed' } | { k: 'official' } | { k: 'person'; id: string } | { k: 'thread'; id: string } | { k: 'mine' };

type Tab = UserKind | 'going';

function Tabs({ own, kind, onKind }: { own: boolean; kind: Tab; onKind: (k: Tab) => void }) {
  const list: [Tab, string][] = [['posts', 'Posts'], ['reposts', 'Reposts'], ['going', 'Going'], ...(own ? ([['saved', 'Saved']] as [Tab, string][]) : [])];
  return (
    <div className="pf-seg sp-seg" role="group" aria-label="Show">
      {list.map(([k, l]) => <button key={k} type="button" aria-pressed={kind === k} onClick={() => onKind(k)}>{l}</button>)}
    </div>
  );
}

/** The events a person is going to. Anyone who opens the profile can see them. */
function GoingList({ userId, own }: { userId: string; own: boolean }) {
  const [items, setItems] = useState<EventItem[] | null>(null);
  useEffect(() => { let on = true; void listGoingEvents(userId).then((r) => on && setItems(r), () => on && setItems([])); return () => { on = false; }; }, [userId]);
  if (!items) return <Loading label="Loading events" />;
  if (items.length === 0) return <EmptyState title="No events yet">{own ? 'Tap "I\'m going" on an event and it shows here. Anyone who opens your profile can see it.' : 'Events this person is going to show here.'}</EmptyState>;
  return <ul className="event-grid event-grid--big sp-going">{items.map((e) => <li key={e.id}><EventCard event={e} big /></li>)}</ul>;
}

const EMPTY: Record<UserKind, { title: string; text: string }> = {
  posts: { title: 'No posts yet', text: 'Posts and responses show here.' },
  reposts: { title: 'No reposts yet', text: 'Posts reposted from the timeline show here. Anyone who opens this profile can see them.' },
  saved: { title: 'Nothing saved', text: 'Tap the bookmark on a post to keep it here. Only you can see what you save.' },
};

/**
 * Everything about posts in one place: the timeline, a post with its thread, a person's page (posts, reposts, saved) and the Snacktic page.
 * It keeps its own back stack so "back" always returns to where you were. `start="mine"` is your own list, used inside your profile.
 */
export function SpreadSection({ start = 'feed', startPerson, onExit, extras = [], header = null }: { start?: 'feed' | 'mine'; startPerson?: string; onExit?: () => void; extras?: ReactNode[]; header?: ReactNode }) {
  const { profile, status } = useAuth();
  const [stack, setStack] = useState<View[]>([startPerson ? { k: 'person', id: startPerson } : start === 'mine' ? { k: 'mine' } : { k: 'feed' }]);
  const depth = useRef(1);
  const [writing, setWriting] = useState<{ replyTo: SpreadPost | null } | null>(null);
  const [canAs, setCanAs] = useState(false);
  const [hideFab, setHideFab] = useState(false);
  const [tab, setKind] = useState<Tab>('posts');
  const kind: UserKind = tab === 'going' ? 'posts' : tab;
  const [refresh, setRefresh] = useState(0);
  const look = useMyLook(profile?.id);
  const mix = useMixCards(start === 'feed');
  const view = stack[stack.length - 1];
  depth.current = stack.length;
  const feedMode = start === 'feed';
  // While you are in the feed the page turns immersive: no top bar, a clean page, stars in dark mode.
  useEffect(() => {
    if (!feedMode) return undefined;
    document.documentElement.dataset.section = 'feed';
    return () => { delete document.documentElement.dataset.section; };
  }, [feedMode]);

  const push = useCallback((v: View) => { setStack((s) => [...s, v]); setKind('posts'); window.history.pushState({ sp: true }, ''); window.scrollTo(0, 0); }, []);
  const back = useCallback(() => { if (depth.current <= 1) { onExit?.(); return; } setStack((s) => (s.length > 1 ? s.slice(0, -1) : s)); }, [onExit]);
  // The phone's back button goes back inside Spread first.
  useEffect(() => {
    const on = () => setStack((s) => (s.length > 1 ? s.slice(0, -1) : s));
    window.addEventListener('popstate', on);
    return () => window.removeEventListener('popstate', on);
  }, []);
  // Leaving a post or a profile: swipe in from the left edge, or tap Feed in the menu.
  useEffect(() => {
    let sx = -1;
    let sy = 0;
    const start = (e: TouchEvent) => { const t = e.touches[0]; sx = t.clientX < 36 ? t.clientX : -1; sy = t.clientY; };
    const end = (e: TouchEvent) => {
      if (sx < 0) return;
      const t = e.changedTouches[0];
      if (t.clientX - sx > 70 && Math.abs(t.clientY - sy) < 60) setStack((s) => (s.length > 1 ? s.slice(0, -1) : s));
      sx = -1;
    };
    const tap = (e: MouseEvent) => {
      if ((e.target as HTMLElement).closest('.app-nav__link[aria-current="page"]')) setStack((s) => (s.length > 1 ? [s[0]] : s));
    };
    document.addEventListener('touchstart', start, { passive: true });
    document.addEventListener('touchend', end, { passive: true });
    document.addEventListener('click', tap);
    return () => { document.removeEventListener('touchstart', start); document.removeEventListener('touchend', end); document.removeEventListener('click', tap); };
  }, []);
  const signedIn = status === 'signed-in';
  useEffect(() => { if (!signedIn) return; void settleSpread(); void getSnackticProfile().then((i) => setCanAs(i.canPost)); }, [signedIn]);
  useEffect(() => {
    let last = window.scrollY;
    const on = () => {
      const y = window.scrollY;
      if (Math.abs(y - last) < 8) return;
      const away = y > last && y > 120;
      setHideFab(away);
      // the bottom menu slides away while reading and comes back on the first scroll up
      if (start === 'feed') { if (away) document.documentElement.dataset.nav = 'away'; else delete document.documentElement.dataset.nav; }
      last = y;
    };
    window.addEventListener('scroll', on, { passive: true });
    return () => { window.removeEventListener('scroll', on); delete document.documentElement.dataset.nav; };
  }, [start]);

  const actions: PostActions = {
    onOpen: (p) => push({ k: 'thread', id: p.id }),
    onRespond: (p) => setWriting({ replyTo: p }),
    onOpenSnacktic: () => push({ k: 'official' }),
    onOpenPerson: (id) => { if (id) push({ k: 'person', id }); },
  };

  const loadFeed = useCallback((before?: string) => listSpread(before, false), []);
  const loadOfficial = useCallback((before?: string) => listSpread(before, true), []);
  const personId = view.k === 'person' ? view.id : profile?.id ?? '';
  const loadPerson = useCallback((before?: string) => listUserPosts(personId, kind, before), [personId, kind]);

  let body: ReactNode = null;
  if (view.k === 'feed') {
    body = <PostList key="feed" load={loadFeed} actions={actions} track extras={[...extras, ...mix]} every={12} refreshKey={refresh} resurface={start === 'feed' ? listResurface : undefined} empty={{ title: 'Nothing here yet', text: 'Tap + to post the first one.' }} />;
  } else if (view.k === 'official') {
    body = (
      <>
        <OfficialHeader onBack={back} isOwner={profile?.role === 'owner'} />
        <PostList key="official" load={loadOfficial} actions={actions} refreshKey={refresh} empty={{ title: 'Nothing yet', text: 'Snacktic has not posted yet.' }} />
      </>
    );
  } else if (view.k === 'thread') {
    body = (
      <>
        <button type="button" className="sp-top" onClick={back}><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.400" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M15 5l-7 7 7 7" /></svg><strong>Post</strong></button>
        <ThreadView key={view.id} postId={view.id} actions={actions} refreshKey={refresh} onRespond={(p) => setWriting({ replyTo: p })} />
        <h3 className="sp-more-title">More from the Feed</h3>
        <PostList key={`more-${view.id}`} load={loadFeed} actions={actions} empty={{ title: 'Nothing more yet', text: 'You have seen it all.' }} />
      </>
    );
  } else if (profile) {
    const own = view.k === 'mine' || view.id === profile.id;
    body = (
      <>
        {view.k === 'person' && <PersonHeader userId={view.id} onBack={back} />}
        <Tabs own={own} kind={tab} onKind={setKind} />
        {tab === 'going' ? <GoingList key={personId} userId={personId} own={own} /> : <PostList key={`${personId}-${kind}`} load={loadPerson} actions={actions} refreshKey={refresh} empty={EMPTY[kind]} />}
      </>
    );
  }

  return (
    <div className="sp-root">
      {feedMode && <span className="sp-stars" aria-hidden="true" />}
      {feedMode && (
        <header className="sp-bar">
          <Link to="/" className="sp-bar__logo" aria-label="Snacktic home"><Logo size={30} showWordmark /></Link>
          {!profile && status !== 'loading' && <Link to="/profile" className="sp-bar__join">Sign up free</Link>}
          {profile && (
            <Link to="/profile" className="sp-bar__me" aria-label="Your profile">
              <span className="sp-avatar sp-avatar--tiny2" aria-hidden="true">{look.avatarUrl ? <img src={look.avatarUrl} alt="" /> : profile.username.charAt(0).toUpperCase()}</span>
            </Link>
          )}
        </header>
      )}
      {view.k === 'feed' && header}
      {view.k === 'feed' && profile && (
        <button type="button" className="sp-prompt" onClick={() => setWriting({ replyTo: null })}>
          <span className="sp-avatar" aria-hidden="true">{look.avatarUrl ? <img src={look.avatarUrl} alt="" /> : profile.username.charAt(0).toUpperCase()}</span>
          <span className="sp-prompt__t"><strong>{profile.username}</strong><span>What's new?</span></span>
        </button>
      )}
      {body}
      {profile && view.k === 'feed' && (
        <button type="button" className={`sp-fab${hideFab ? ' sp-fab--away' : ''}`} aria-label="Write a post" onClick={() => setWriting({ replyTo: null })}>
          <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.600" strokeLinecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg>
        </button>
      )}
      {writing && profile && (
        <Composer
          userId={profile.id}
          name={profile.username || 'Student'}
          avatarUrl={look.avatarUrl}
          canPostAsSnacktic={canAs}
          replyTo={writing.replyTo}
          onClose={() => setWriting(null)}
          onPosted={() => { setWriting(null); setRefresh((n) => n + 1); }}
        />
      )}
    </div>
  );
}
