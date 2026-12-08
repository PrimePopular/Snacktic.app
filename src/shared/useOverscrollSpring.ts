import { useEffect } from 'react';

const MAX = 70; // furthest the page can be pulled up, in pixels
const RESIST = 0.4; // how much of the finger's movement the page follows

/** Is something between the touched spot and the page itself scrolling by its own (a list, a sheet, a sideways row)? */
function insideOtherScroller(start: EventTarget | null, root: HTMLElement): boolean {
  let el = start instanceof HTMLElement ? start : null;
  while (el && el !== document.body && el !== document.documentElement) {
    if (el.hasAttribute('data-no-spring') || el.getAttribute('role') === 'dialog') return true;
    const cs = getComputedStyle(el);
    const scrollsY = /(auto|scroll)/.test(cs.overflowY) && el.scrollHeight > el.clientHeight + 1;
    const scrollsX = /(auto|scroll)/.test(cs.overflowX) && el.scrollWidth > el.clientWidth + 1;
    if (scrollsY || scrollsX || cs.position === 'fixed') return el !== root;
    el = el.parentElement;
  }
  return false;
}

/**
 * A soft spring at the BOTTOM of a page only: keep pulling up after the last item and the content follows your finger a
 * little, then springs back with a small bounce. It tells the person there is nothing more. The top is left alone, so
 * pulling down there still refreshes the page. Touch only; never for lists, sheets or sideways rows; off for people who
 * prefer less motion.
 */
export function useOverscrollSpring(selector: string): void {
  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    let el: HTMLElement | null = null;
    let eligible = false; // this touch began on the page itself, not on a list or sheet
    let anchorY: number | null = null; // where the finger was when the page reached its end
    let startX = 0;
    let startY = 0;
    let sideways = false;

    const atBottom = () => window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 2;

    const settle = () => {
      if (el && el.style.transform) {
        el.style.transition = 'transform 0.55s cubic-bezier(0.2, 1.6, 0.4, 1)';
        el.style.transform = '';
      }
      anchorY = null;
      eligible = false;
    };

    const onStart = (e: TouchEvent) => {
      el = document.querySelector<HTMLElement>(selector);
      anchorY = null;
      sideways = false;
      eligible = Boolean(el) && e.touches.length === 1 && !insideOtherScroller(e.target, el as HTMLElement);
      if (eligible && el) {
        startX = e.touches[0].clientX;
        startY = e.touches[0].clientY;
        el.style.transition = 'none';
      }
    };

    const onMove = (e: TouchEvent) => {
      if (!eligible || !el || sideways) return;
      const t = e.touches[0];
      if (anchorY === null) {
        if (Math.abs(t.clientX - startX) > Math.abs(t.clientY - startY) + 6) {
          sideways = true;
          return;
        }
        // Start counting from the moment the page runs out, even if the finger was already moving (momentum scrolling).
        if (atBottom() && t.clientY < startY) anchorY = t.clientY;
        else {
          startY = t.clientY;
          return;
        }
      }
      const pull = anchorY - t.clientY;
      if (pull <= 0) {
        el.style.transform = '';
        return;
      }
      if (e.cancelable) e.preventDefault();
      el.style.transform = `translate3d(0, ${-Math.min(MAX, pull * RESIST)}px, 0)`;
    };

    document.addEventListener('touchstart', onStart, { passive: true });
    document.addEventListener('touchmove', onMove, { passive: false });
    document.addEventListener('touchend', settle, { passive: true });
    document.addEventListener('touchcancel', settle, { passive: true });
    return () => {
      document.removeEventListener('touchstart', onStart);
      document.removeEventListener('touchmove', onMove);
      document.removeEventListener('touchend', settle);
      document.removeEventListener('touchcancel', settle);
      if (el) {
        el.style.transform = '';
        el.style.transition = '';
      }
    };
  }, [selector]);
}
