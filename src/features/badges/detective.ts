import { useEffect } from 'react';
import { useAuth } from '../authentication';
import { useRoutePath } from '../../core/router';
import { detectiveStatus, detectiveVisit } from './earnedService';
import { toast } from '../../shared/toast';

/** Which page a route is. Pages with tabs (Discover, Profile) are counted by their tab instead. Admin pages never count. */
const PATHS: Record<string, string> = {
  '/': 'home', '/news': 'discover-news', '/billboards': 'feed', '/games': 'games', '/gallery': 'gallery', '/duo': 'duo', '/find-a-friend': 'find-a-friend',
  '/support': 'support', '/fp-store': 'fp-store', '/rewards': 'rewards', '/terms': 'terms', '/privacy': 'privacy', '/fair-play': 'fair-play',
  '/anonymous': 'anonymous', '/saved': 'saved', '/my-events': 'my-events', '/about': 'about',
};
export const discoverSlug = (section: string): string => (section === 'events' ? 'discover' : `discover-${section}`);
export const profileSlug = (tab: string): string => (tab === 'overview' ? 'profile' : `profile-${tab}`);

const seen = new Set<string>();
const STAY_MS = 2500;

/** Counts a page for the Detective badge once it has stayed open for a couple of seconds. */
export function usePageVisit(slug: string | null | undefined): void {
  const { status } = useAuth();
  useEffect(() => {
    if (!slug || status !== 'signed-in' || seen.has(slug)) return undefined;
    const t = window.setTimeout(() => { seen.add(slug); void detectiveVisit(slug); }, STAY_MS);
    return () => window.clearTimeout(t);
  }, [slug, status]);
}

/** Mounted once in the app: counts the plain pages, and says when a new page appeared. */
export function PageTracker() {
  const { status } = useAuth();
  const path = useRoutePath();
  usePageVisit(PATHS[path] ?? null);
  useEffect(() => {
    if (status === 'signed-out') { seen.clear(); return; }
    if (status !== 'signed-in') return;
    void detectiveStatus().then((d) => {
      if (!d) return;
      d.slugs.forEach((s) => seen.add(s));
      if (d.newPage) toast('A new page appeared somewhere on Snacktic. Go find it, detective.', 'ok');
    });
  }, [status]);
  return null;
}
