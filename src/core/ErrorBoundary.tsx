import { Component } from 'react';
import type { ErrorInfo, ReactNode } from 'react';

/** Forget the files the phone saved for Snacktic, then load the newest version. Safe: no account data is stored there. */
export async function resetAndReload(): Promise<void> {
  try {
    const registrations = (await navigator.serviceWorker?.getRegistrations()) ?? [];
    await Promise.all(registrations.map((r) => r.unregister()));
    if ('caches' in window) {
      const names = await caches.keys();
      await Promise.all(names.map((n) => caches.delete(n)));
    }
  } catch {
    /* reload anyway */
  }
  window.location.reload();
}

interface State {
  failed: boolean;
  detail: string;
}

const STALE = /dynamically imported module|Importing a module script failed|ChunkLoadError|Loading chunk|Failed to fetch/i;
/** After an update, a phone can hold old files that no longer match the new ones. Fix it once, by itself, instead of showing a crash. */
export function recoverOnceFromStaleFiles(message: string): boolean {
  if (!STALE.test(message)) return false;
  try {
    const last = Number(sessionStorage.getItem('snacktic.autofix') ?? '0');
    if (Date.now() - last < 10 * 60_000) return false;
    sessionStorage.setItem('snacktic.autofix', String(Date.now()));
  } catch { /* still try */ }
  void resetAndReload();
  return true;
}

/**
 * Catches a crash on any screen so the person sees a short message and a button, never a blank white page.
 * Styled inline on purpose: it must work even if the app's own styles are the problem.
 */
export class ErrorBoundary extends Component<{ children: ReactNode }, State> {
  state: State = { failed: false, detail: '' };

  static getDerivedStateFromError(error: unknown): State {
    return { failed: true, detail: error instanceof Error ? `${error.name}: ${error.message}`.slice(0, 300) : String(error).slice(0, 300) };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('[app] a screen crashed', error, info.componentStack);
    recoverOnceFromStaleFiles(error.message);
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div style={{ minHeight: '100dvh', display: 'grid', placeItems: 'center', padding: 24, background: '#fff8ef', color: '#35231f', fontFamily: 'system-ui, sans-serif', textAlign: 'center' }}>
        <div style={{ maxWidth: 320 }}>
          <img src="/mascot/ouch.webp" alt="" width={140} height={140} style={{ margin: '0 auto 8px', display: 'block' }} />
          <h1 style={{ fontSize: 22, margin: '0 0 8px' }}>Something went wrong</h1>
          <p style={{ margin: '0 0 20px', lineHeight: 1.4 }}>Your points are safe. Tap the button to reload Snacktic.</p>
          <button type="button" onClick={() => void resetAndReload()} style={{ border: 0, borderRadius: 999, background: '#35231f', color: '#fff8ef', padding: '14px 28px', font: 'inherit', fontWeight: 700 }}>
            Reload
          </button>
          {this.state.detail && (
            <details style={{ marginTop: 18, fontSize: 12, opacity: 0.75 }}>
              <summary>Details for the team</summary>
              <p style={{ wordBreak: 'break-word', margin: '8px 0 0' }}>{this.state.detail}</p>
            </details>
          )}
        </div>
      </div>
    );
  }
}
