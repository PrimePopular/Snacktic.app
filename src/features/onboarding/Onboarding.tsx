import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { CSSProperties } from 'react';
import { claimTourSteps, markDone, syncTourOwner } from './tourPoints';
import { GoogleButton, useAuth, useSignupBonus } from '../authentication';
import { navigate, useRoutePath } from '../../core/router';
import { supabase } from '../../services/database';
import { listCommunityLinks } from '../community';
import { playTap } from '../../services/sound';
import { InstallStep } from './InstallStep';
import { MascotRig } from '../../shared/components/MascotRig';
import type { Expression } from '../../shared/components/MascotRig';
import { tourSteps } from './tourSteps';
import './onboarding.css';

const SEEN_KEY = 'snacktic.tourSeen';
const OPEN_EVENT = 'snacktic:open-tour';
/** People skip past guides without reading, so Next and Skip wait this long on every step. */
const HOLD_MS = 2000;
const NAV_ROOM = 96;

function hasSeen(): boolean {
  try {
    return localStorage.getItem(SEEN_KEY) === '1';
  } catch {
    return true; // storage blocked: do not nag on every visit
  }
}

const SEEN_AT_KEY = 'snacktic.tourSeenAt';
const NEW_ACCOUNT_MS = 15 * 60 * 1000;
const JUST_SEEN_MS = 30 * 60 * 1000;

function userKey(id: string): string {
  return `${SEEN_KEY}.${id}`;
}

function markSeen(userId?: string): void {
  try {
    localStorage.setItem(SEEN_KEY, '1');
    localStorage.setItem(SEEN_AT_KEY, String(Date.now()));
    if (userId) localStorage.setItem(userKey(userId), '1');
  } catch {
    /* ignore */
  }
}

/**
 * Should a signed-in person get the tour? The flag lives in the browser, so a brand-new account on a browser that already showed
 * the tour to someone else would skip it. So a brand-new account still gets it, unless this browser showed the tour a moment ago
 * (the person just finished it as a guest and then signed up).
 */
async function signedInNeedsTour(userId: string): Promise<boolean> {
  try {
    if (localStorage.getItem(userKey(userId)) === '1') return false;
    if (!hasSeen()) return true;
    const { data } = (await supabase?.auth.getUser()) ?? { data: null };
    const created = data?.user?.created_at ? Date.parse(data.user.created_at) : NaN;
    if (!Number.isFinite(created) || Date.now() - created > NEW_ACCOUNT_MS) return false;
    const seenAt = Number(localStorage.getItem(SEEN_AT_KEY) ?? 0);
    return Date.now() - seenAt > JUST_SEEN_MS;
  } catch {
    return false;
  }
}

/** Opens the tour again (used by the "Take the tour" buttons in Profile and Support). */
export function openOnboarding(): void {
  window.dispatchEvent(new Event(OPEN_EVENT));
}

interface Box {
  top: number;
  left: number;
  width: number;
  height: number;
}

const PAD = 8;

/** The lit-up area for a part of the screen. A tall part is cut short so the guide never covers what it explains. */
function measure(el: HTMLElement, maxHeight: number): Box {
  const r = el.getBoundingClientRect();
  const top = Math.max(4, r.top - PAD);
  const left = Math.max(4, r.left - PAD);
  const height = Math.min(r.height + PAD * 2, Math.max(110, maxHeight), window.innerHeight - top - 4);
  return { top, left, width: Math.min(window.innerWidth - left - 4, r.width + PAD * 2), height };
}

/** Waits for a part of the screen to appear (the screen may still be loading), then scrolls it to the top area. */
async function findTarget(name: string): Promise<HTMLElement | null> {
  for (let i = 0; i < 25; i++) {
    const el = document.querySelector<HTMLElement>(`[data-tour="${name}"]`);
    if (el) {
      el.scrollIntoView({ block: 'start', behavior: 'smooth' });
      await new Promise((r) => window.setTimeout(r, 420));
      return el;
    }
    await new Promise((r) => window.setTimeout(r, 100));
  }
  return null;
}

/** Text that types itself out, one letter at a time. Instant for people who prefer less motion. */
function useTypewriter(text: string, restartKey: string): { shown: string; done: boolean } {
  const [count, setCount] = useState(0);
  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setCount(text.length);
      return;
    }
    setCount(0);
    let i = 0;
    const id = window.setInterval(() => {
      i += 1;
      setCount(i);
      if (i >= text.length) window.clearInterval(id);
    }, 22);
    return () => window.clearInterval(id);
  }, [text, restartKey]);
  return { shown: text.slice(0, count), done: count >= text.length };
}

/**
 * The guided tour. It opens by itself once for anyone who has not seen it. A guide (the Snacktic cookie, with eyes that follow what
 * it points at) walks the person through the real app: it moves to a screen, dims everything except one part, and explains that
 * part in typed-out text. On some steps the person taps the lit-up button themselves, and the guide nudges them if they tap
 * somewhere else. It stays out of the way of what it is explaining. Each finished part earns Crumb Points, saved for visitors until
 * they sign up. A bold Sign up button stays on screen (always optional), and Next and Skip wait two seconds on each step.
 */
export function Onboarding({ ready }: { ready: boolean }) {
  const auth = useAuth();
  const path = useRoutePath();
  const bonus = useSignupBonus();
  const [open, setOpen] = useState(false);
  const [index, setIndex] = useState(0);
  const [box, setBox] = useState<Box | null>(null);
  const [held, setHeld] = useState(true);
  const [nudge, setNudge] = useState(0);
  const [vendorLink, setVendorLink] = useState<string | null>(null);
  const [cheer, setCheer] = useState(0);
  const [toast, setToast] = useState<{ text: string; key: number } | null>(null);
  // A community link named "Vendors" (a WhatsApp chat link) adds an "I'm a vendor" button on the last step. The owner sets it in Admin > Community links.
  useEffect(() => {
    let alive = true;
    listCommunityLinks().then((l) => {
      const v = l.find((x) => /vendor/i.test(x.name));
      if (!alive || !v) return;
      const msg = encodeURIComponent("Hello Snacktic team, I'm a vendor and I'd like to advertise my business on Snacktic. My business name is: ");
      setVendorLink(/wa\.me|whatsapp\.com/i.test(v.url) && !v.url.includes('text=') ? `${v.url}${v.url.includes('?') ? '&' : '?'}text=${msg}` : v.url);
    }, () => undefined);
    return () => { alive = false; };
  }, []);
  const [pointer, setPointer] = useState<{ x: number; y: number } | null>(null);
  const [lostTap, setLostTap] = useState(false);
  const [bubbleH, setBubbleH] = useState(300);
  const targetRef = useRef<HTMLElement | null>(null);
  const nextRef = useRef<HTMLButtonElement | null>(null);
  const bubbleRef = useRef<HTMLDivElement | null>(null);
  const nudgeTimer = useRef<number | undefined>(undefined);

  const guest = auth.status === 'signed-out';
  const signedIn = auth.status === 'signed-in';
  const step = tourSteps[index];
  const text = step.text.replace('{bonus}', String(bonus));
  const { shown, done } = useTypewriter(text, `${open}-${index}`);
  const nudging = nudge > 0;
  const [poked, setPoked] = useState(false);
  const pokeTimer = useRef(0);
  const pokeIt = () => {
    window.clearTimeout(pokeTimer.current);
    setPoked(true);
    pokeTimer.current = window.setTimeout(() => setPoked(false), 1600);
  };
  const nudgeText = step.tap ? 'Not there! Your cookie says: tap the glowing spot.' : 'Hold on, I am still talking! Press Next when you are ready.';

  useEffect(() => {
    if (!ready || auth.status === 'loading' || open) return;
    if (path.startsWith('/r/') || path.startsWith('/i/') || path.startsWith('/t/') || path.startsWith('/admin') || path === '/reset-password') return;
    let cancelled = false;
    const begin = () => {
      if (cancelled) return;
      setIndex(0);
      setOpen(true);
      if (path !== '/') navigate('/');
    };
    const id = auth.profile?.id;
    if (auth.status === 'signed-in' && id) {
      void signedInNeedsTour(id).then((need) => need && begin());
    } else if (!hasSeen()) {
      begin();
    }
    return () => {
      cancelled = true;
    };
  }, [ready, auth.status, auth.profile?.id, path, open]);

  useEffect(() => {
    const show = () => {
      setIndex(0);
      setOpen(true);
      navigate('/');
    };
    window.addEventListener(OPEN_EVENT, show);
    return () => window.removeEventListener(OPEN_EVENT, show);
  }, []);

  // While the tour runs, ads stay out of the lists it explains.
  useEffect(() => {
    if (!open) return;
    document.body.setAttribute('data-tour-open', '1');
    return () => document.body.removeAttribute('data-tour-open');
  }, [open]);

  // On every step: hold the buttons for two seconds, and reset the "stuck" helper.
  useEffect(() => {
    if (!open) return;
    setHeld(true);
    setLostTap(false);
    setNudge(0);
    const hold = window.setTimeout(() => setHeld(false), HOLD_MS);
    const lost = step.tap ? window.setTimeout(() => setLostTap(true), 7000) : undefined;
    return () => {
      window.clearTimeout(hold);
      if (lost) window.clearTimeout(lost);
    };
  }, [open, index, step.tap]);

  useLayoutEffect(() => {
    if (bubbleRef.current) setBubbleH(bubbleRef.current.offsetHeight);
  }, [open, index, nudging, step.extras, step.last]);

  const place: 'top' | 'bottom' | 'center' = !box || step.last || step.extras ? 'center' : box.top + box.height / 2 > window.innerHeight * 0.6 ? 'top' : 'bottom';

  // Find and light up the target.
  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setBox(null);
    targetRef.current = null;
    if (!step.target) return;
    void findTarget(step.target).then((el) => {
      if (cancelled || !el) return;
      targetRef.current = el;
      const r = el.getBoundingClientRect();
      const lowDown = r.top + r.height / 2 > window.innerHeight * 0.6;
      setBox(measure(el, lowDown ? 9999 : window.innerHeight - NAV_ROOM - bubbleH - 24 - r.top));
    });
    return () => {
      cancelled = true;
    };
  }, [open, index, step.target, bubbleH]);

  // Keep the spotlight on the target if the screen is resized or scrolled.
  useEffect(() => {
    if (!open) return;
    const update = () => {
      const el = targetRef.current;
      if (!el) return;
      const r = el.getBoundingClientRect();
      const lowDown = r.top + r.height / 2 > window.innerHeight * 0.6;
      setBox(measure(el, lowDown ? 9999 : window.innerHeight - NAV_ROOM - bubbleH - 24 - r.top));
    };
    window.addEventListener('resize', update);
    window.addEventListener('scroll', update, true);
    return () => {
      window.removeEventListener('resize', update);
      window.removeEventListener('scroll', update, true);
    };
  }, [open, bubbleH]);

  // The guide's eyes follow the last touch, unless it is pointing at something.
  useEffect(() => {
    if (!open) return;
    let last = 0;
    const move = (x: number, y: number) => {
      const now = Date.now();
      if (now - last < 120) return;
      last = now;
      setPointer({ x, y });
    };
    const onPointer = (e: PointerEvent) => move(e.clientX, e.clientY);
    window.addEventListener('pointermove', onPointer, true);
    window.addEventListener('pointerdown', onPointer, true);
    return () => {
      window.removeEventListener('pointermove', onPointer, true);
      window.removeEventListener('pointerdown', onPointer, true);
    };
  }, [open]);

  const showToast = useCallback((message: string) => {
    setToast({ text: message, key: Date.now() });
    setCheer((c) => c + 1);
    window.setTimeout(() => setToast(null), 2600);
  }, []);

  /** A part of the tour is finished: save it, and for signed-in students collect the points now. */
  const finishStep = useCallback(
    (id: string) => {
      void (async () => {
        if (signedIn) await syncTourOwner();
        const fresh = markDone(id);
        if (!fresh) return;
        if (signedIn) {
          const points = await claimTourSteps([id]);
          if (points > 0) showToast(`+${points} Crumb ${points === 1 ? 'Point' : 'Points'}`);
        } else {
          showToast('+1 Crumb Point saved. Sign up to collect it');
        }
      })();
    },
    [signedIn, showToast],
  );

  const close = useCallback(() => {
    // Only reaching the end of the tour earns the last point. Skipping it earns nothing.
    if (tourSteps[index]?.last) finishStep('join');
    markSeen(auth.profile?.id);
    setOpen(false);
    navigate('/');
  }, [finishStep, index, auth.profile?.id]);

  const signUp = useCallback(() => {
    finishStep(tourSteps[index].id);
    markSeen(auth.profile?.id);
    setOpen(false);
    navigate('/profile');
  }, [finishStep, index, auth.profile?.id]);

  const go = useCallback(
    (to: number) => {
      if (to < 0 || to >= tourSteps.length) return;
      if (to > index) finishStep(tourSteps[index].id);
      playTap();
      setIndex(to);
      if (tourSteps[to].path !== path) navigate(tourSteps[to].path);
    },
    [path, index, finishStep],
  );

  // A "tap it yourself" step: when the person taps the lit-up button, carry on to the next step.
  useEffect(() => {
    if (!open || !step.tap || !box) return;
    const el = targetRef.current;
    if (!el) return;
    const onTap = () => window.setTimeout(() => go(index + 1), 350);
    el.addEventListener('click', onTap, { once: true });
    return () => el.removeEventListener('click', onTap);
  }, [open, step.tap, box, index, go]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && !held && close();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, held, close]);

  useEffect(() => {
    if (open && !held && done) nextRef.current?.focus();
  }, [open, held, done, index]);

  /** The person tapped the dimmed area: the guide reacts instead of letting the tap through. */
  const onDimTap = () => {
    window.clearTimeout(nudgeTimer.current);
    setNudge((n) => n + 1);
    nudgeTimer.current = window.setTimeout(() => setNudge(0), 2600);
  };

  if (!open) return null;

  const last = Boolean(step.last);
  const canNext = !held && done;
  const lookAt = box ? { x: box.left + box.width / 2, y: box.top + box.height / 2 } : pointer;
  const stepFace: Record<string, Expression> = { hello: 'happy', letsgo: 'wink', yummy: 'love', whoa: 'wow', hm: 'think', yay: 'sparkle' };
  const expression: Expression = poked ? 'love' : nudging ? 'wow' : cheer > 0 && toast ? 'sparkle' : stepFace[step.pose ?? 'hello'] ?? 'idle';
  const talking = !done && !nudging && !poked;
  const mrect = bubbleRef.current?.getBoundingClientRect();
  const look = lookAt && mrect ? { x: (lookAt.x - (mrect.left + mrect.width / 2)) / (window.innerWidth / 2), y: (lookAt.y - (mrect.top + 70)) / (window.innerHeight / 2) } : null;
  const lean = look ? Math.max(-8, Math.min(8, look.x * 10)) : 0;
  const hero = index === 0 || last;

  const dim = (style: CSSProperties) => <div className="tour-dim" style={style} onPointerDown={onDimTap} aria-hidden="true" />;

  return (
    <div className="tour" role="dialog" aria-modal="true" aria-label="Snacktic guided tour">
      {box ? (
        <>
          {dim({ top: 0, left: 0, right: 0, height: box.top })}
          {dim({ top: box.top + box.height, left: 0, right: 0, bottom: 0 })}
          {dim({ top: box.top, left: 0, width: box.left, height: box.height })}
          {dim({ top: box.top, left: box.left + box.width, right: 0, height: box.height })}
          <div className={`tour-ring${step.tap ? ' tour-ring--tap' : ''}${nudging ? ' tour-ring--nudge' : ''}`} style={{ top: box.top, left: box.left, width: box.width, height: box.height }} aria-hidden="true" />
          {/* On "explain" steps the lit-up part is look-only; on "tap it yourself" steps it is open. */}
          {!step.tap && <div className="tour-shield" style={{ top: box.top, left: box.left, width: box.width, height: box.height }} onPointerDown={onDimTap} />}
        </>
      ) : (
        <div className="tour-dim tour-dim--full" onPointerDown={onDimTap} aria-hidden="true" />
      )}

      {guest && (
        <button type="button" className="tour-signup-pill" onClick={signUp}>
          Sign up free
        </button>
      )}

      {toast && (
        <p key={toast.key} className="tour-toast" role="status">
          {toast.text}
        </p>
      )}

      <div ref={bubbleRef} className={`tour-bubble tour-bubble--${place}${hero ? ' tour-bubble--hero' : ''}`}>
        <div className="tour-bubble__head">
          <button type="button" className="tour-mascot" onClick={pokeIt} aria-label="Tickle the guide">
            <MascotRig expression={expression} talking={talking} look={look} lean={lean} size={hero ? 160 : 92} />
          </button>
          <div>
            <h2>{nudging ? 'Whoa there!' : step.title}</h2>
            <p className="tour-bubble__count">
              {index + 1} of {tourSteps.length}
            </p>
          </div>
        </div>
        <p className="tour-bubble__text" aria-hidden="true">
          <span className="tour-bubble__ghost">{nudging ? nudgeText : text}</span>
          <span className="tour-bubble__typed">
            {nudging ? nudgeText : shown}
            {!done && !nudging && <span className="tour-caret" />}
          </span>
        </p>
        <p className="visually-hidden" aria-live="polite">
          {nudging ? nudgeText : text}
        </p>

        {step.extras && <InstallStep />}

        {last && guest && (
          <div className="tour-final">
            <button type="button" className="signup-cta" onClick={signUp}>
              Sign up
            </button>
            <GoogleButton label="Sign up with Google" />
          </div>
        )}

        <div className="tour__hold" aria-hidden="true">
          <span key={`${index}-${open}`} className="tour__hold-fill" style={{ animationDuration: `${HOLD_MS}ms` }} />
        </div>

        <div className="tour-actions">
          {index > 0 && !last && (
            <button type="button" className="btn btn--secondary" onClick={() => go(index - 1)}>
              Back
            </button>
          )}
          {last ? (
            <>
              <button type="button" ref={nextRef} className={guest ? 'btn btn--primary' : 'btn btn--secondary'} disabled={held} onClick={guest ? signUp : close}>
                Let’s go
              </button>
              {guest && (
                <button type="button" className="link-button" disabled={held} onClick={close}>
                  Maybe later
                </button>
              )}
              {vendorLink && (
                <a className="link-button" href={vendorLink} target="_blank" rel="noopener noreferrer">
                  I’m a vendor. Message the team
                </a>
              )}
            </>
          ) : step.tap ? (
            lostTap && (
              <button type="button" className="link-button" onClick={() => go(index + 1)}>
                Can’t find it? Take me there
              </button>
            )
          ) : (
            <button type="button" ref={nextRef} className="btn btn--primary" disabled={!canNext} onClick={() => go(index + 1)}>
              Next
            </button>
          )}
          {!last && (
            <button type="button" className="link-button" disabled={held} onClick={close}>
              Skip the tour
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
