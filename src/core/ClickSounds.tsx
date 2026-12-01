import { useEffect } from 'react';
import { playCrunch } from '../services/sound';

/**
 * Plays the crunch when a student taps a button, link, tab or card anywhere in the app. Add data-silent to anything that should
 * stay quiet. Games that run inside their own frame play their own sounds. The sound switch in Profile turns it all off.
 */
export function ClickSounds() {
  useEffect(() => {
    const onDown = (event: PointerEvent) => {
      const el = (event.target as Element | null)?.closest?.('button, a[href], [role="button"], [role="tab"], summary, label.btn');
      if (!el || el.closest('[data-silent]')) return;
      if ((el as HTMLButtonElement).disabled || el.getAttribute('aria-disabled') === 'true') return;
      playCrunch();
    };
    document.addEventListener('pointerdown', onDown, true);
    return () => document.removeEventListener('pointerdown', onDown, true);
  }, []);
  return null;
}
