import { lazy } from 'react';
import type { ComponentType } from 'react';

const RELOAD_KEY = 'snacktic.chunkReload';

/**
 * A page that is only downloaded when someone opens it, so the first screen loads faster.
 * After an update the old file may be gone from the server: then we reload once to pick up the new version.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function lazyPage<T extends ComponentType<any>>(load: () => Promise<{ default: T }>) {
  return lazy(() =>
    load().then(
      (m) => {
        try { sessionStorage.removeItem(RELOAD_KEY); } catch { /* private mode */ }
        return m;
      },
      (err: unknown) => {
        let tried = false;
        try { tried = sessionStorage.getItem(RELOAD_KEY) === '1'; sessionStorage.setItem(RELOAD_KEY, '1'); } catch { /* private mode */ }
        if (!tried) window.location.reload();
        throw err;
      },
    ),
  );
}
