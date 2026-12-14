import { useEffect, useState } from 'react';

/** How long an ad must be watched before a retry or an in-game extra unlocks. */
export const AD_WATCH_SECONDS = 40;

/**
 * Counts down only while the ad is really on screen: the clock stops when the student switches to another tab or app, or the
 * phone screen goes off, and carries on when they come back. `started` is any non-zero value once the ad is showing.
 */
export function useWatchTimer(started: number, seconds = AD_WATCH_SECONDS): number {
  const [left, setLeft] = useState(seconds);
  useEffect(() => {
    if (!started) return;
    let watched = 0;
    let last = Date.now();
    const tick = () => {
      const now = Date.now();
      if (document.visibilityState === 'visible' && document.hasFocus()) watched += now - last;
      last = now;
      setLeft(Math.max(0, Math.ceil(seconds - watched / 1000)));
    };
    tick();
    const timer = window.setInterval(tick, 250);
    return () => window.clearInterval(timer);
  }, [started, seconds]);
  return left;
}
