/**
 * Minimal hash-based router. Owned by the Foundation developer.
 *
 * Why hash routing (e.g. /#/discover)?
 *  - Works on any static host (Cloudflare Pages free tier) with no rewrite rules.
 *  - Works offline once the PWA shell is cached, with no server involved.
 *  - Adds zero dependencies. Replacing it later only touches this file.
 */
import { useEffect, useRef, useSyncExternalStore } from 'react';
import type { AnchorHTMLAttributes, CSSProperties, ReactElement } from 'react';
import { isActive, navItems } from './navigation';
import { recentTap } from '../shared/lastTap';

export type Params = Record<string, string>;

export interface RouteDef {
  /** Pattern such as "/games/:id". */
  path: string;
  /** Used for the browser tab title and screen-reader announcements. */
  title: string;
  render: (params: Params) => ReactElement;
}

function normalize(hash: string): string {
  let path = hash.replace(/^#/, '').split('?')[0];
  if (!path.startsWith('/')) path = '/' + path;
  if (path.length > 1) path = path.replace(/\/+$/, '');
  return path || '/';
}

function subscribe(callback: () => void): () => void {
  window.addEventListener('hashchange', callback);
  return () => window.removeEventListener('hashchange', callback);
}

function getSnapshot(): string {
  return normalize(window.location.hash);
}

/** Returns the current path, e.g. "/discover". Re-renders on navigation. */
export function useRoutePath(): string {
  return useSyncExternalStore(subscribe, getSnapshot, () => '/');
}

/** The last page the student was on that was not Profile, so tapping Profile again can take them back there. */
let lastOutsideProfile = '/';
if (typeof window !== 'undefined') {
  const remember = () => {
    const now = normalize(window.location.hash);
    if (!now.startsWith('/profile')) lastOutsideProfile = now;
  };
  remember();
  window.addEventListener('hashchange', remember);
}
export function pathBeforeProfile(): string {
  return lastOutsideProfile;
}

export function navigate(to: string): void {
  window.location.hash = to;
}

type LinkProps = Omit<AnchorHTMLAttributes<HTMLAnchorElement>, 'href'> & { to: string };

export function Link({ to, ...rest }: LinkProps) {
  return <a href={`#${to}`} {...rest} />;
}

export function matchPath(pattern: string, path: string): Params | null {
  const patternParts = pattern.split('/').filter(Boolean);
  const pathParts = path.split('/').filter(Boolean);
  if (patternParts.length !== pathParts.length) return null;

  const params: Params = {};
  for (let i = 0; i < patternParts.length; i++) {
    const expected = patternParts[i];
    const actual = pathParts[i];
    if (expected.startsWith(':')) {
      params[expected.slice(1)] = decodeURIComponent(actual);
    } else if (expected !== actual) {
      return null;
    }
  }
  return params;
}

interface RouterProps {
  routes: RouteDef[];
  notFound: ReactElement;
}

export function Router({ routes, notFound }: RouterProps) {
  const path = useRoutePath();
  const isFirstRender = useRef(true);
  const prevPath = useRef(path);

  let element: ReactElement = notFound;
  let title = 'Page not found';
  for (const route of routes) {
    const params = matchPath(route.path, path);
    if (params) {
      element = route.render(params);
      title = route.title;
      break;
    }
  }

  useEffect(() => {
    document.title = `${title} · Snacktic`;
    if (isFirstRender.current) {
      isFirstRender.current = false;
      return;
    }
    // After navigating, start at the top and move focus to the page content
    // so keyboard and screen-reader users land in the right place.
    window.scrollTo(0, 0);
    document.getElementById('main-content')?.focus({ preventScroll: true });
  }, [path, title]);

  // Which way the page slides in: along the bottom tabs, or up from the tab it came from.
  const from = navItems.findIndex((i) => isActive(i, prevPath.current));
  const to = navItems.findIndex((i) => isActive(i, path));
  const segment = (p: string) => p.split('/')[1] ?? '';
  const dir = segment(prevPath.current) === segment(path) ? 'none' : from >= 0 && to >= 0 && from !== to ? (to > from ? 'fwd' : 'back') : 'up';
  useEffect(() => {
    prevPath.current = path;
  }, [path]);

  // Opening Profile from the avatar: the page opens out of the avatar, like a circle growing.
  const growRef = useRef<{ seg: string; tap: { x: number; y: number } | null }>({ seg: '', tap: null });
  if (growRef.current.seg !== segment(path)) {
    const tap = segment(path) === 'profile' ? recentTap() : null;
    growRef.current = { seg: segment(path), tap: tap?.el?.closest?.('.avatar-button, .top-bar__signin') ? { x: tap.x, y: tap.y } : null };
  }
  const fromAvatar = growRef.current.tap;
  return (
    <div
      className="route-view"
      data-dir={fromAvatar ? 'none' : dir}
      data-grow={fromAvatar ? 'avatar' : undefined}
      style={fromAvatar ? ({ '--gx': `${Math.round(fromAvatar.x)}px`, '--gy': `${Math.round(fromAvatar.y)}px` } as CSSProperties) : undefined}
      key={segment(path)}
    >
      {element}
    </div>
  );
}
