import { useEffect, useState } from 'react';
import { BADGE_EVENT, EARNED_INFO, earnChecks, earnNightCrawler, myEarnedBadges, recordUsage, setDarkUnlocked } from './earnedService';
import type { EarnedSlug } from './earnedService';
import { useAuth } from '../authentication';

/** Checks for the night badge when the app opens, and covers the whole screen when any badge is earned. */
export function BadgeMoment() {
  const { status, profile } = useAuth();
  const [slug, setSlug] = useState<EarnedSlug | null>(null);
  useEffect(() => {
    const on = (e: Event) => setSlug((e as CustomEvent<EarnedSlug>).detail);
    window.addEventListener(BADGE_EVENT, on);
    return () => window.removeEventListener(BADGE_EVENT, on);
  }, []);
  useEffect(() => {
    if (status === 'signed-out') setDarkUnlocked(false);
    if (status !== 'signed-in' || !profile) return undefined;
    void myEarnedBadges();
    const check = () => { if (new Date().getHours() >= 21) void earnNightCrawler(); };
    check();
    const t = window.setInterval(check, 10 * 60_000);
    // Time spent here, counted only while the screen is open and visible, sent in small steps.
    let pending = 0;
    let last = Date.now();
    const tick = window.setInterval(() => {
      const now = Date.now();
      if (document.visibilityState === 'visible' && now - last < 20_000) pending += (now - last) / 1000;
      last = now;
    }, 5000);
    const flush = window.setInterval(() => { if (pending >= 30) { const s = Math.min(90, pending); pending -= s; void recordUsage(s); } }, 30_000);
    const first = window.setTimeout(() => void earnChecks(), 4000);
    const checks = window.setInterval(() => void earnChecks(), 15 * 60_000);
    return () => { window.clearInterval(t); window.clearInterval(tick); window.clearInterval(flush); window.clearInterval(checks); window.clearTimeout(first); };
  }, [status, profile]);
  if (!slug) return null;
  const info = EARNED_INFO[slug];
  return (
    <div className="bm" role="dialog" aria-modal="true" aria-label={`You earned ${info.name}`}>
      <div className="bm__card">
        <span className="bm__emoji" aria-hidden="true">{info.emoji}</span>
        <p className="bm__small">New badge</p>
        <h2>{info.name}</h2>
        <p>{info.moment}</p>
        <button type="button" className="bm__ok" onClick={() => setSlug(null)} autoFocus>Nice</button>
      </div>
    </div>
  );
}
