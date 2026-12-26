import { useEffect, useState } from 'react';
import { BADGE_EVENT, EARNED_INFO, earnNightCrawler, myEarnedBadges, setDarkUnlocked } from './earnedService';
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
    if (status !== 'signed-in' || !profile) return undefined;
    if (profile.role === 'owner' || profile.role === 'admin' || profile.role === 'editor') setDarkUnlocked(true);
    void myEarnedBadges();
    const check = () => { if (new Date().getHours() >= 21) void earnNightCrawler(); };
    check();
    const t = window.setInterval(check, 10 * 60_000);
    return () => window.clearInterval(t);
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
