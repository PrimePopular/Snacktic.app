/**
 * Every tap gets a small, quick answer. When someone lifts a finger on a button, link, tab or switch, it gives one short pulse,
 * so nothing ever feels like it did not register. Pure feel: it never changes what the tap does.
 */
const TARGETS = 'button, a[href], [role="tab"], [role="button"], summary, label.checkbox, .segmented button';

export function initTapFeedback(): void {
  if (typeof document === 'undefined') return;
  document.addEventListener(
    'pointerup',
    (event) => {
      const el = (event.target as Element | null)?.closest?.(TARGETS) as HTMLElement | null;
      if (!el || (el as HTMLButtonElement).disabled) return;
      el.classList.remove('tap-pulse');
      // Restart the animation even when tapped twice quickly.
      void el.offsetWidth;
      el.classList.add('tap-pulse');
      window.setTimeout(() => el.classList.remove('tap-pulse'), 420);
    },
    { passive: true },
  );
}
