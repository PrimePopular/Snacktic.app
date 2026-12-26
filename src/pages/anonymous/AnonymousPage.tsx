import { useCallback, useEffect, useId, useRef, useState } from 'react';
import type { CSSProperties } from 'react';
import { AdCard, useRotatedAds } from '../../features/ads';
import { earnAmebo } from '../../features/badges';
import { getMyPenName, listAnonFeed, postAnon, recordAnonViews, reportAnon, shareAnonPost, useAnonStatus } from '../../features/anonymous';
import type { AnonPost } from '../../features/anonymous';
import { useAuth } from '../../features/authentication';
import { EventCard, listCategories, listUpcomingEvents } from '../../features/events';
import type { EventCategory, EventItem } from '../../features/events';
import { Link } from '../../core/router';
import { Button, EmptyState, Loading, Modal, PageHeader, TextAreaField, TextField } from '../../shared/components';
import '../profile/profile.css';
import './anonymous.css';

const GUIDE_KEY = 'snacktic.anonGuideSeen';
const MAX = 2000;
const MIN = 10;

/** A few night-sky colour pairs. A post always gets the same one, picked from its id. */
const TONES = [
  ['#2b1d3a', '#5a3a6b'], ['#1d2b3a', '#2f5d7c'], ['#3a1d2b', '#7c3a5d'], ['#1d3a30', '#2f7c63'], ['#3a2f1d', '#7c5d2f'], ['#2a1c19', '#6b4a3a'],
] as const;
function tone(id: string): { '--tone-a': string; '--tone-b': string } {
  let n = 0;
  for (let i = 0; i < id.length; i += 1) n = (n * 31 + id.charCodeAt(i)) >>> 0;
  const t = TONES[n % TONES.length];
  return { '--tone-a': t[0], '--tone-b': t[1] };
}

/** Every pen name gets its own pair of colours, always the same, so you can spot a regular writer. No pen name: a quiet grey-violet. */
function avatarColours(penName: string | null | undefined): { '--av-a': string; '--av-b': string } {
  if (!penName) return { '--av-a': '#4b4570', '--av-b': '#2d2a45' };
  let n = 7;
  for (let i = 0; i < penName.length; i += 1) n = (n * 33 + penName.charCodeAt(i)) >>> 0;
  const hue = n % 360;
  return { '--av-a': `hsl(${hue} 70% 58%)`, '--av-b': `hsl(${(hue + 50) % 360} 65% 38%)` };
}

function ago(iso: string): string {
  const mins = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60_000));
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins} min ago`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `${hours} h ago`;
  return `${Math.round(hours / 24)} d ago`;
}

/** Anonymous nights: a separate feed of confessions and experiences. No names, no likes, no comments; just the words and a view count. */
export default function AnonymousPage() {
  const auth = useAuth();
  const signedIn = auth.status === 'signed-in';
  const status = useAnonStatus(signedIn);
  const ads = useRotatedAds('anonymous');
  const [posts, setPosts] = useState<AnonPost[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [composing, setComposing] = useState(false);
  const [step, setStep] = useState(0);
  const [text, setText] = useState('');
  const [ownedPen, setOwnedPen] = useState<string | null>(null);
  const [usePen, setUsePen] = useState(false);
  const [penInput, setPenInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);
  const [guideOpen, setGuideOpen] = useState(false);
  const guideTitle = useId();
  // The whole screen goes dark while you are here (see anonymous.css, html[data-night]).
  useEffect(() => {
    document.documentElement.dataset.night = '1';
    return () => {
      delete document.documentElement.dataset.night;
    };
  }, []);
  // Ads come after every 3rd, 4th or 5th post, in an order that changes each visit, so it never feels like a pattern.
  const gaps = useRef<number[]>(Array.from({ length: 30 }, () => 3 + Math.floor(Math.random() * 3)));
  const seen = useRef(new Set<string>());
  const pending = useRef<string[]>([]);

  const load = useCallback(async () => {
    try {
      setPosts(await listAnonFeed());
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Something went wrong.');
    }
  }, []);

  useEffect(() => {
    if (!signedIn) return;
    void load();
    void getMyPenName().then((n) => {
      setOwnedPen(n);
      if (n) setUsePen(true);
    });
  }, [signedIn, load]);

  useEffect(() => {
    try {
      if (signedIn && !localStorage.getItem(GUIDE_KEY)) setGuideOpen(true);
    } catch {
      /* the guide simply shows again next time */
    }
  }, [signedIn]);
  const closeGuide = () => {
    setGuideOpen(false);
    try {
      localStorage.setItem(GUIDE_KEY, '1');
    } catch {
      /* ignore */
    }
  };

  // A view is counted once per post per visit, when it scrolls onto the screen. They are sent in small batches.
  useEffect(() => {
    const timer = window.setInterval(() => {
      if (pending.current.length > 0) void recordAnonViews(pending.current.splice(0, 50));
    }, 4000);
    return () => {
      window.clearInterval(timer);
      if (pending.current.length > 0) void recordAnonViews(pending.current.splice(0, 50));
    };
  }, []);
  // Scrolled past every post of the night (at least 5): the Amebo badge.
  const amebo = useRef(false);
  useEffect(() => {
    const t = window.setInterval(() => {
      if (amebo.current || !posts || posts.length < 5) return;
      if (posts.every((p) => seen.current.has(p.id))) { amebo.current = true; void earnAmebo(); }
    }, 3000);
    return () => window.clearInterval(t);
  }, [posts]);
  const watch = useCallback((node: HTMLElement | null, id: string) => {
    if (!node || seen.current.has(id) || typeof IntersectionObserver === 'undefined') return;
    const io = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting) && !seen.current.has(id)) {
        seen.current.add(id);
        pending.current.push(id);
        io.disconnect();
      }
    }, { threshold: 0.6 });
    io.observe(node);
  }, []);

  // All hooks stay above this early return, or a refresh (signed out for a moment) crashes the page.
  const [eventPool, setEventPool] = useState<{ items: EventItem[]; categories: EventCategory[] }>({ items: [], categories: [] });
  useEffect(() => {
    let alive = true;
    void Promise.all([listUpcomingEvents(), listCategories('event')])
      .then(([items, categories]) => alive && setEventPool({ items: items.slice(0, 12).sort(() => Math.random() - 0.5), categories }))
      .catch(() => undefined);
    return () => { alive = false; };
  }, []);
  const [reading, setReading] = useState<AnonPost | null>(null);

  if (!signedIn) {
    return (
      <>
        <PageHeader title="Anonymous nights" />
        <EmptyState title="Sign in to read and share" action={<Button to="/profile">Sign in or create an account</Button>}>
          Anonymous nights are for Snacktic students with an account.
        </EmptyState>
      </>
    );
  }

  const length = text.trim().length;
  const tooShort = length < MIN;

  async function send() {
    setBusy(true);
    setMessage(null);
    const body = text.trim();
    const pen = usePen ? (ownedPen ?? penInput.trim()) : null;
    try {
      const id = await postAnon(body, pen || null);
      if (pen && !ownedPen) setOwnedPen(pen);
      // Show it straight away at the top.
      setPosts((list) => [{ id, body, views: 0, createdAt: new Date().toISOString(), reported: false, penName: pen || null }, ...(list ?? [])]);
      setText('');
      setStep(0);
      setComposing(false);
      setMessage({ kind: 'ok', text: 'Shared! It is the first one below.' });
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (e) {
      setMessage({ kind: 'error', text: e instanceof Error ? e.message : 'Something went wrong.' });
    }
    setBusy(false);
  }

  async function sharePost(post: AnonPost) {
    const result = await shareAnonPost(post);
    if (result === 'copied') setMessage({ kind: 'ok', text: 'Copied. Paste it in a chat.' });
    if (result === 'failed') setMessage({ kind: 'error', text: "Couldn't share that one." });
  }

  async function report(post: AnonPost) {
    if (!window.confirm('Report this post? If enough people report it, it is hidden until an admin looks.')) return;
    try {
      await reportAnon(post.id);
      setPosts((list) => (list ?? []).map((p) => (p.id === post.id ? { ...p, reported: true } : p)));
    } catch (e) {
      setMessage({ kind: 'error', text: e instanceof Error ? e.message : 'Something went wrong.' });
    }
  }

  // Upcoming events are mixed in now and then (never games), and the most viewed post of the week is pinned on top.
  const top = (posts ?? []).reduce<AnonPost | null>((best, p) => (p.views >= 10 && (!best || p.views > best.views) ? p : best), null);
  const ordered = top ? [top, ...(posts ?? []).filter((p) => p.id !== top.id)] : (posts ?? []);

  const rows: { key: string; post?: AnonPost; ad?: (typeof ads)[number]; event?: EventItem; i: number; pinned?: boolean }[] = [];
  let sinceAd = 0;
  let gapIndex = 0;
  let eventIndex = 0;
  ordered.forEach((post, i) => {
    rows.push({ key: post.id, post, i, pinned: top !== null && i === 0 });
    if ((i + 1) % 6 === 0 && eventIndex < eventPool.items.length) {
      rows.push({ key: `ev-${eventPool.items[eventIndex].id}`, event: eventPool.items[eventIndex], i });
      eventIndex += 1;
    }
    sinceAd += 1;
    if (ads.length > 0 && sinceAd >= gaps.current[gapIndex % gaps.current.length]) {
      rows.push({ key: `ad-${i}`, ad: ads[gapIndex % ads.length], i });
      sinceAd = 0;
      gapIndex += 1;
    }
  });

  const penProblem = usePen && !ownedPen && !/^[A-Za-z0-9][A-Za-z0-9 _-]{2,23}$/.test(penInput.trim());

  return (
    <div className="anon">
      <header className="anon__hero">
        <span className="anon__aurora" aria-hidden="true" />
        <span className="anon__shoot" aria-hidden="true" />
        <span className="anon__moon" aria-hidden="true" />
        <h1>Anonymous nights</h1>
        <p>Confessions, experiences, things you deeply want to share. Your name is never shown. No likes, no comments.</p>
        <span className="anon__chip">{status.enabled ? (status.open ? '🌙 Open tonight, closes Sunday night' : '🌙 Reading time · opens Friday 9pm') : '🌙 Taking a break'}</span>
      </header>

      {!status.enabled ? (
        <p className="anon__note">Anonymous nights are taking a break. Check back soon.</p>
      ) : status.open ? (
        composing ? (
          <section className="anon__composer" aria-label="Write an anonymous post">
            <div className="progress-bar" role="progressbar" aria-valuemin={1} aria-valuemax={3} aria-valuenow={step + 1} aria-label={`Step ${step + 1} of 3`}>
              <span style={{ width: `${((step + 1) / 3) * 100}%` }} />
            </div>
            {step === 0 && (
              <div className="auth-step" key="w">
                <h2 className="auth-step__title">What do you want to share?</h2>
                <TextAreaField label="Your story" value={text} maxLength={MAX} onChange={(e) => setText(e.target.value)} />
                <p className="text-small anon__count">{length} / {MAX}{tooShort && length > 0 ? ` · write at least ${MIN} characters` : ''}</p>
                <div className="ann__actions">
                  <Button variant="secondary" onClick={() => { setComposing(false); setMessage(null); }}>Cancel</Button>
                  <Button disabled={tooShort} onClick={() => setStep(1)}>Next</Button>
                </div>
              </div>
            )}
            {step === 1 && (
              <div className="auth-step" key="n">
                <h2 className="auth-step__title">Who are you tonight?</h2>
                <div className="anon__choices" role="radiogroup" aria-label="Post as">
                  <button type="button" role="radio" aria-checked={!usePen} className={`anon__choice ${!usePen ? 'anon__choice--on' : ''}`} onClick={() => setUsePen(false)}>
                    <strong>Just anonymous</strong><span>No name at all</span>
                  </button>
                  <button type="button" role="radio" aria-checked={usePen} className={`anon__choice ${usePen ? 'anon__choice--on' : ''}`} onClick={() => setUsePen(true)}>
                    <strong>{ownedPen ? `Use ${ownedPen}` : 'Use a pen name'}</strong><span>{ownedPen ? 'Your pen name' : 'So people can tell your posts apart'}</span>
                  </button>
                </div>
                {usePen && !ownedPen && (
                  <>
                    <TextField label="Pick your pen name" value={penInput} maxLength={24} onChange={(e) => setPenInput(e.target.value)} placeholder="Night Owl" />
                    <p className="text-small text-secondary">3 to 24 letters or numbers. It becomes yours for good and nobody else can use it. Pick one that does not give you away.</p>
                  </>
                )}
                {message && message.kind === 'error' && <p className="form-error" role="status">{message.text}</p>}
                <div className="ann__actions">
                  <Button variant="secondary" onClick={() => setStep(0)}>Back</Button>
                  <Button disabled={penProblem} onClick={() => setStep(2)}>Next</Button>
                </div>
              </div>
            )}
            {step === 2 && (
              <div className="auth-step" key="c">
                <h2 className="auth-step__title">Ready to post?</h2>
                <p className="anon__as">Posting as <strong>{usePen ? (ownedPen ?? penInput.trim()) : 'Anonymous'}</strong></p>
                <blockquote className="anon__preview">{text.trim()}</blockquote>
                <p className="text-small text-secondary">Your name is never shown to other students, only the words and a view count. You can not edit it after posting, and it disappears after a week. Please be kind: no hate, and if you must mention someone, use an alias. <Link to="/privacy">How we protect you</Link></p>
                <div className="ann__actions">
                  <Button variant="secondary" onClick={() => setStep(1)}>Back</Button>
                  <Button disabled={busy} onClick={() => void send()}>Post</Button>
                </div>
              </div>
            )}
          </section>
        ) : (
          <div className="anon__open">
            <strong>Anonymous night is open</strong>
            <span>Tell us an experience, a confession, or something you deeply want to share.</span>
            <Button onClick={() => { setComposing(true); setStep(0); setMessage(null); }}>Share something</Button>
          </div>
        )
      ) : (
        <p className="anon__note">Posting opens Friday at 9pm and closes Sunday night. You can read what people shared any time.</p>
      )}

      {message && !(composing && step === 1) && <p className={message.kind === 'ok' ? 'form-notice' : 'form-error'} role="status">{message.text}</p>}
      <p className="text-small"><button type="button" className="link-button" onClick={() => setGuideOpen(true)}>How does this work?</button></p>

      {error ? (
        <EmptyState title="We couldn't load the feed">{error}</EmptyState>
      ) : posts === null ? (
        <Loading label="Loading the feed" />
      ) : posts.length === 0 ? (
        <EmptyState title="Nothing here yet">When people share on anonymous night, it appears here.</EmptyState>
      ) : (
        <ul className="anon__list">
          {rows.map((row) =>
            row.ad ? (
              <li key={row.key} className="anon__ad"><AdCard ad={row.ad} /></li>
            ) : row.event ? (
              <li key={row.key} className="anon__event">
                <span className="anon__event-tag">On campus soon</span>
                <EventCard event={row.event} category={eventPool.categories.find((c) => c.id === row.event!.categoryId)} />
              </li>
            ) : row.post ? (
              <li key={row.key} className={`anon__post${row.pinned ? ' anon__post--top' : ''}`} style={{ ...tone(row.post.id), ...avatarColours(row.post.penName), '--i': Math.min(row.i, 8) } as CSSProperties} ref={(n) => watch(n, row.post!.id)}>
                <span className="anon__quote" aria-hidden="true">“</span>
                <span className="anon__avatar" aria-hidden="true">{row.post.penName ? row.post.penName.charAt(0).toUpperCase() : '?'}</span>
                <div className="anon__head">
                  <strong>{row.post.penName ?? 'Anonymous'}</strong>
                  <span>· {ago(row.post.createdAt)}</span>
                </div>
                {row.pinned && <span className="anon__pin">Most viewed this week</span>}
                <p className={row.post.body.length > 320 ? 'anon__clamp' : undefined}>{row.post.body}</p>
                {row.post.body.length > 320 && <button type="button" className="anon__more" onClick={() => setReading(row.post!)}>Read the full post</button>}
                <div className="anon__meta">
                  <span><svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true"><path fill="currentColor" d="M12 5C6.5 5 2.7 9.2 1.5 12c1.2 2.8 5 7 10.5 7s9.3-4.2 10.5-7C21.3 9.2 17.5 5 12 5Zm0 11.5A4.5 4.5 0 1 1 12 7.5a4.5 4.5 0 0 1 0 9Zm0-2.3a2.2 2.2 0 1 0 0-4.4 2.2 2.2 0 0 0 0 4.4Z" /></svg> {row.post.views.toLocaleString()}</span>
                  <button type="button" className="anon__share" onClick={() => void sharePost(row.post!)} aria-label="Share this post">
                    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="18" cy="5" r="2.6" /><circle cx="6" cy="12" r="2.6" /><circle cx="18" cy="19" r="2.6" /><path d="m8.3 10.7 7.4-4.4M8.3 13.3l7.4 4.4" /></svg>
                    Share
                  </button>
                </div>
                {row.post.reported ? (
                  <span className="anon__flag anon__flag--done" aria-label="You reported this">Reported</span>
                ) : (
                  <button type="button" className="anon__flag" onClick={() => void report(row.post!)} aria-label="Report this post" title="Report">
                    <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 21V4M5 4h11l-2 4 2 4H5" /></svg>
                  </button>
                )}
              </li>
            ) : null,
          )}
        </ul>
      )}

      <Modal open={reading !== null} onClose={() => setReading(null)} labelledBy={guideTitle}>
        {reading && (
          <div className="anon__full">
            <h2 id={guideTitle}>{reading.penName ?? 'Anonymous'}</h2>
            <p>{reading.body}</p>
            <Button onClick={() => setReading(null)}>Close</Button>
          </div>
        )}
      </Modal>

      <Modal open={guideOpen} onClose={closeGuide} labelledBy={guideTitle}>
        <div className="buy-sheet event-guide">
          <h2 id={guideTitle}>Anonymous nights</h2>
          <ol className="event-guide__steps">
            <li><strong>Posting opens Friday at 9pm</strong> and closes Sunday night. You can read any time.</li>
            <li><strong>Your name is never shown.</strong> Posts show no account. There are no likes or comments, only a view count. Want to be recognised? Pick a pen name that is yours for good.</li>
            <li><strong>Up to 3 posts a day</strong>, up to 2000 characters. Posts vanish after a week.</li>
            <li><strong>Be kind.</strong> If you must mention someone, use an alias. Hurtful posts can be reported and removed. <Link to="/privacy">Read how we protect your identity</Link>.</li>
          </ol>
          <Button onClick={closeGuide}>Got it</Button>
        </div>
      </Modal>
    </div>
  );
}
