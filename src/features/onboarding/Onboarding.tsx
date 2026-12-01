import { useCallback, useEffect, useRef, useState } from 'react';
import type { CSSProperties } from 'react';
import { GoogleButton, useAuth, useSignupBonus } from '../authentication';
import { navigate, useRoutePath } from '../../core/router';
import { InstallCard } from '../../pwa/install';
import { playTap } from '../../services/sound';
import { Mascot } from './Mascot';
import { tourSteps } from './tourSteps';
import './onboarding.css';

const SEEN_KEY = 'snacktic.tourSeen';
const OPEN_EVENT = 'snacktic:open-tour';
/** People skip past guides without reading, so Next and Skip wait this long on every step. */
const HOLD_MS = 2000;

function hasSeen(): boolean {
  try {
    return localStorage.getItem(SEEN_KEY) === '1';
  } catch {
    return true; // storage blocked: do not nag on every visit
  }
}

function markSeen(): void {
  try {
    localStorage.setItem(SEEN_KEY, '1');
  } catch {
    /* ignore */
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

function measure(el: HTMLElement): Box {
  const r = el.getBoundingClientRect();
  const top = Math.max(4, r.top - PAD);
  const left = Math.max(4, r.left - PAD);
  return { top, left, width: Math.min(window.innerWidth - left - 4, r.width + PAD * 2), height: Math.min(window.innerHeight - top - 4, r.height + PAD * 2) };
}

/** Waits for a part of the screen to appear (the screen may still be loading), then scrolls it into view. */
async function findTarget(name: string): Promise<HTMLElement | null> {
  for (let i = 0; i < 25; i++) {
    const el = document.querySelector<HTMLElement>(`[data-tour="${name}"]`);
    if (el) {
      el.scrollIntoView({ block: 'center', behavior: 'smooth' });
      await new Promise((r) => window.setTimeout(r, 380));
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
    }, 24);
    return () => window.clearInterval(id);
  }, [text, restartKey]);
  return { shown: text.slice(0, count), done: count >= text.length };
}

/**
 * The guided tour. It opens by itself once for anyone who has not seen it. It walks the person through the real app: it moves to a
 * screen, dims everything except one part, and explains that part in typed-out text, with a guide who waves. On some steps the
 * person taps the lit-up button themselves. A bold Sign up button stays on screen the whole time (it is always optional), and
 * Next and Skip wait two seconds on each step so it is actually read. Anyone can reopen it from Profile or Support.
 */
export function Onboarding({ ready }: { ready: boolean }) {
  const auth = useAuth();
  const path = useRoutePath();
  const bonus = useSignupBonus();
  const [open, setOpen] = useState(false);
  const [index, setIndex] = useState(0);
  const [box, setBox] = useState<Box | null>(null);
  const [held, setHeld] = useState(true);
  const targetRef = useRef<HTMLElement | null>(null);
  const nextRef = useRef<HTMLButtonElement | null>(null);

  const guest = auth.status === 'signed-out';
  const step = tourSteps[index];
  const text = step.text.replace('{bonus}', String(bonus));
  const { shown, done } = useTypewriter(text, `${open}-${index}`);

  useEffect(() => {
    if (!ready || auth.status === 'loading' || open) return;
    if (path.startsWith('/r/') || path.startsWith('/t/') || path.startsWith('/admin') || path === '/reset-password') return;
    if (hasSeen()) return;
    setIndex(0);
    setOpen(true);
    if (path !== '/') navigate('/');
  }, [ready, auth.status, path, open]);

  useEffect(() => {
    const show = () => {
      setIndex(0);
      setOpen(true);
      navigate('/');
    };
    window.addEventListener(OPEN_EVENT, show);
    return () => window.removeEventListener(OPEN_EVENT, show);
  }, []);

  // On every step: hold the buttons for two seconds, find and light up the target.
  useEffect(() => {
    if (!open) return;
    setHeld(true);
    const timer = window.setTimeout(() => setHeld(false), HOLD_MS);
    return () => window.clearTimeout(timer);
  }, [open, index]);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setBox(null);
    targetRef.current = null;
    if (!step.target) return;
    void findTarget(step.target).then((el) => {
      if (cancelled || !el) return;
      targetRef.current = el;
      setBox(measure(el));
    });
    return () => {
      cancelled = true;
    };
  }, [open, index, step.target]);

  // Keep the spotlight on the target if the screen is resized or scrolled.
  useEffect(() => {
    if (!open) return;
    const update = () => targetRef.current && setBox(measure(targetRef.current));
    window.addEventListener('resize', update);
    window.addEventListener('scroll', update, true);
    return () => {
      window.removeEventListener('resize', update);
      window.removeEventListener('scroll', update, true);
    };
  }, [open]);

  const close = useCallback(() => {
    markSeen();
    setOpen(false);
    navigate('/');
  }, []);

  const signUp = useCallback(() => {
    markSeen();
    setOpen(false);
    navigate('/profile');
  }, []);

  const go = useCallback(
    (to: number) => {
      if (to < 0 || to >= tourSteps.length) return;
      playTap();
      setIndex(to);
      if (tourSteps[to].path !== path) navigate(tourSteps[to].path);
    },
    [path],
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

  if (!open) return null;

  const last = Boolean(step.last);
  const canNext = !held && done;
  const nearTop = box ? box.top + box.height / 2 < window.innerHeight / 2 : false;
  const place = last || step.extras || !box ? 'center' : nearTop ? 'bottom' : 'top';

  const dim = (style: CSSProperties) => <div className="tour-dim" style={style} aria-hidden="true" />;

  return (
    <div className="tour" role="dialog" aria-modal="true" aria-label="Snacktic guided tour">
      {box ? (
        <>
          {dim({ top: 0, left: 0, right: 0, height: box.top })}
          {dim({ top: box.top + box.height, left: 0, right: 0, bottom: 0 })}
          {dim({ top: box.top, left: 0, width: box.left, height: box.height })}
          {dim({ top: box.top, left: box.left + box.width, right: 0, height: box.height })}
          <div className={`tour-ring${step.tap ? ' tour-ring--tap' : ''}`} style={{ top: box.top, left: box.left, width: box.width, height: box.height }} aria-hidden="true" />
          {/* Blocks taps on the lit-up part unless this is a "tap it yourself" step. */}
          {!step.tap && <div className="tour-shield" style={{ top: box.top, left: box.left, width: box.width, height: box.height }} />}
        </>
      ) : (
        <div className="tour-dim tour-dim--full" aria-hidden="true" />
      )}

      {guest && (
        <button type="button" className="tour-signup-pill" onClick={signUp}>
          Sign up free
        </button>
      )}

      <div className={`tour-bubble tour-bubble--${place}`}>
        <div className="tour-bubble__head">
          <Mascot size={last ? 96 : 72} burst={step.burst} />
          <div>
            <h2>{step.title}</h2>
            <p className="tour-bubble__count">
              {index + 1} of {tourSteps.length}
            </p>
          </div>
        </div>
        <p className="tour-bubble__text" aria-hidden="true">
          {shown}
          {!done && <span className="tour-caret" />}
        </p>
        <p className="visually-hidden" aria-live="polite">
          {text}
        </p>

        {step.extras && <InstallCard />}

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
            <button type="button" ref={nextRef} className="btn btn--secondary" disabled={held} onClick={close}>
              {guest ? 'Maybe later' : "Let's go"}
            </button>
          ) : (
            <button type="button" ref={nextRef} className="btn btn--primary" disabled={!canNext} onClick={() => go(index + 1)}>
              {step.tap ? 'Skip this tap' : 'Next'}
            </button>
          )}
          {!last && (
            <button type="button" className="link-button" disabled={held} onClick={close}>
              Skip the tour
            </button>
          )}
        </div>
        {guest && !last && (
          <p className="tour__small">
            Already have an account?{' '}
            <button type="button" className="link-button" onClick={signUp}>
              Sign in
            </button>
          </p>
        )}
      </div>
    </div>
  );
}
