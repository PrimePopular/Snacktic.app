import { useEffect, useRef, useState } from 'react';
import type { PointerEvent } from 'react';
import { Link } from '../../core/router';
import { isAdminRole, roleLabel, useAuth } from '../../features/authentication';
import { getBalance, POINTS_CHANGED_EVENT } from '../../features/points';
import { useCountUp } from '../../shared/useCountUp';

/**
 * The Snack Pass: your profile as a ticket. It tilts and catches the light under your finger,
 * your avatar squashes when you tap it, and the points are the biggest thing on it.
 * The stub at the bottom (perforated) holds the two things you do with points.
 */
export function ProfilePass({ onSend, sendOpen }: { onSend: () => void; sendOpen: boolean }) {
  const { profile } = useAuth();
  const [balance, setBalance] = useState<number | null>(null);
  const counted = useCountUp(balance);
  const [boing, setBoing] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let active = true;
    const load = () => { getBalance().then((v) => active && setBalance(v)).catch(() => undefined); };
    load();
    window.addEventListener(POINTS_CHANGED_EVENT, load);
    return () => { active = false; window.removeEventListener(POINTS_CHANGED_EVENT, load); };
  }, []);

  if (!profile) return null;

  function tilt(e: PointerEvent<HTMLDivElement>) {
    const el = ref.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width;
    const y = (e.clientY - r.top) / r.height;
    el.style.setProperty('--ry', `${((x - 0.5) * 14).toFixed(2)}deg`);
    el.style.setProperty('--rx', `${((0.5 - y) * 10).toFixed(2)}deg`);
    el.style.setProperty('--gx', `${(x * 100).toFixed(1)}%`);
    el.style.setProperty('--gy', `${(y * 100).toFixed(1)}%`);
  }
  function rest() {
    const el = ref.current;
    if (!el) return;
    for (const k of ['--rx', '--ry', '--gx', '--gy']) el.style.removeProperty(k);
  }
  function squash() {
    setBoing(false);
    window.requestAnimationFrame(() => setBoing(true));
    try { navigator.vibrate?.(12); } catch { /* ignore */ }
  }

  return (
    <section className="pf-pass" aria-label="Your Snack Pass" ref={ref} onPointerMove={tilt} onPointerLeave={rest} onPointerUp={rest}>
      <div className="pf-pass__top">
        <button type="button" className={`pf-avatar${boing ? ' pf-avatar--boing' : ''}`} onClick={squash} onAnimationEnd={() => setBoing(false)} aria-label={`${profile.username}, tap me`}>
          <span aria-hidden="true">{profile.username.charAt(0).toUpperCase()}</span>
        </button>
        <div className="pf-pass__who">
          <h1>{profile.username}</h1>
          <span className="pf-pass__tag">{isAdminRole(profile.role) ? roleLabel(profile.role) : 'Snacktic member'}</span>
        </div>
      </div>
      <p className="pf-pass__label">Crumb Points</p>
      <p className="pf-pass__points" aria-live="polite">{balance === null ? '–' : counted.value.toLocaleString()}</p>
      <div className="pf-pass__tear" aria-hidden="true" />
      <div className="pf-pass__stub">
        <Link to="/rewards" className="pf-pill pf-pill--ink">Spend points</Link>
        <button type="button" className="pf-pill" aria-expanded={sendOpen} onClick={onSend}>Send points</button>
      </div>
    </section>
  );
}
