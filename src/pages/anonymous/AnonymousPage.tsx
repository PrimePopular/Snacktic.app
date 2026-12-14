import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { AdCard, useRotatedAds } from '../../features/ads';
import { listAnonFeed, postAnon, recordAnonViews, reportAnon, useAnonStatus } from '../../features/anonymous';
import type { AnonPost } from '../../features/anonymous';
import { useAuth } from '../../features/authentication';
import { Button, EmptyState, Loading, Modal, PageHeader, TextAreaField } from '../../shared/components';
import '../profile/profile.css';
import './anonymous.css';

const GUIDE_KEY = 'snacktic.anonGuideSeen';
const MAX = 1000;
const MIN = 10;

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
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);
  const [guideOpen, setGuideOpen] = useState(false);
  const guideTitle = useId();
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
    if (signedIn) void load();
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
    try {
      await postAnon(text.trim());
      setText('');
      setStep(0);
      setComposing(false);
      setMessage({ kind: 'ok', text: 'Shared. Nobody can see who you are.' });
      await load();
    } catch (e) {
      setMessage({ kind: 'error', text: e instanceof Error ? e.message : 'Something went wrong.' });
    }
    setBusy(false);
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

  const rows: { key: string; post?: AnonPost; ad?: (typeof ads)[number] }[] = [];
  (posts ?? []).forEach((post, i) => {
    rows.push({ key: post.id, post });
    if (ads.length > 0 && (i + 1) % 3 === 0) rows.push({ key: `ad-${i}`, ad: ads[Math.floor(i / 3) % ads.length] });
  });

  return (
    <div className="anon">
      <PageHeader title="Anonymous nights" description="Confessions, experiences, things you deeply want to share. No names. No likes. No comments." />

      {!status.enabled ? (
        <p className="anon__note">Anonymous nights are taking a break. Check back soon.</p>
      ) : status.open ? (
        composing ? (
          <section className="anon__composer" aria-label="Write an anonymous post">
            <div className="progress-bar" role="progressbar" aria-valuemin={1} aria-valuemax={2} aria-valuenow={step + 1} aria-label={`Step ${step + 1} of 2`}>
              <span style={{ width: `${((step + 1) / 2) * 100}%` }} />
            </div>
            {step === 0 ? (
              <div className="auth-step" key="w">
                <h2 className="auth-step__title">What do you want to share?</h2>
                <TextAreaField label="Your story" value={text} maxLength={MAX} onChange={(e) => setText(e.target.value)} />
                <p className="text-small anon__count">{length} / {MAX}{tooShort && length > 0 ? ` · write at least ${MIN} characters` : ''}</p>
                <div className="ann__actions">
                  <Button variant="secondary" onClick={() => { setComposing(false); setMessage(null); }}>Cancel</Button>
                  <Button disabled={tooShort} onClick={() => setStep(1)}>Next</Button>
                </div>
              </div>
            ) : (
              <div className="auth-step" key="c">
                <h2 className="auth-step__title">Ready to post?</h2>
                <blockquote className="anon__preview">{text.trim()}</blockquote>
                <p className="text-small text-secondary">It shows no name and no account. People only see the words and a view count. You can not edit it after posting. It disappears after a week. Please be kind: no hate, no names of real people, nothing that hurts.</p>
                <div className="ann__actions">
                  <Button variant="secondary" onClick={() => setStep(0)}>Back</Button>
                  <Button disabled={busy} onClick={() => void send()}>Post anonymously</Button>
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

      {message && <p className={message.kind === 'ok' ? 'form-notice' : 'form-error'} role="status">{message.text}</p>}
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
            ) : row.post ? (
              <li key={row.key} className="anon__post" ref={(n) => watch(n, row.post!.id)}>
                <p>{row.post.body}</p>
                <div className="anon__meta">
                  <span>{row.post.views.toLocaleString()} views · {ago(row.post.createdAt)}</span>
                  {row.post.reported ? <span>Reported</span> : <button type="button" className="link-button" onClick={() => void report(row.post!)}>Report</button>}
                </div>
              </li>
            ) : null,
          )}
        </ul>
      )}

      <Modal open={guideOpen} onClose={closeGuide} labelledBy={guideTitle}>
        <div className="buy-sheet event-guide">
          <h2 id={guideTitle}>Anonymous nights</h2>
          <ol className="event-guide__steps">
            <li><strong>Posting opens Friday at 9pm</strong> and closes Sunday night. You can read any time.</li>
            <li><strong>No names.</strong> Posts show no account. Nobody reads your name, and there are no likes or comments, only a view count.</li>
            <li><strong>Up to 3 posts a day</strong>, up to 1000 characters. Posts vanish after a week.</li>
            <li><strong>Be kind.</strong> Hurtful posts can be reported and removed.</li>
          </ol>
          <Button onClick={closeGuide}>Got it</Button>
        </div>
      </Modal>
    </div>
  );
}
