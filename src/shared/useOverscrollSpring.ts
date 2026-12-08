import { useEffect } from 'react';

const MAX = 84; // furthest the page can be pulled, in pixels
const RESIST = 0.38; // how much of the finger's movement the page follows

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
 * A soft spring at the top and bottom of a page: pull past the end and the content follows your finger a little, then
 * springs back with a small bounce. It shows the page has ended without feeling rigid. Only runs for touch, and only for the
 * page's own scrolling, never for lists, sheets or sideways rows. Does nothing for people who prefer less motion.
 */
export function useOverscrollSpring(selector: string): void {
  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const doc = document.documentElement;
    let startY = 0;
    let startX = 0;
    let edge: 'top' | 'bottom' | null = null;
    let active = false;
    let decided = false;
    let el: HTMLElement | null = null;

    const reset = () => {
      if (el) {
        el.style.transition = 'transform 0.55s cubic-bezier(0.2, 1.6, 0.4, 1)';
        el.style.transform = '';
      }
      active = false;
      decided = false;
      edge = null;
    };

    let both = false; // a short page is at its top and bottom at once: either direction may spring

    const onStart = (e: TouchEvent) => {
      el = document.querySelector<HTMLElement>(selector);
      active = false;
      decided = false;
      edge = null;
      both = false;
      if (!el || e.touches.length !== 1 || insideOtherScroller(e.target, el)) return;
      startY = e.touches[0].clientY;
      startX = e.touches[0].clientX;
      el.style.transition = 'none';
      const atTop = window.scrollY <= 0;
      const atBottom = window.scrollY + window.innerHeight >= doc.scrollHeight - 1;
      both = atTop && atBottom;
      edge = atTop ? 'top' : atBottom ? 'bottom' : null;
    };

    const onMove = (e: TouchEvent) => {
      if (!el || (!edge && !both)) return;
      const dy = e.touches[0].clientY - startY;
      const dx = e.touches[0].clientX - startX;
      if (!decided) {
        if (Math.abs(dy) < 6 && Math.abs(dx) < 6) return;
        decided = true;
        active = Math.abs(dy) > Math.abs(dx) * 1.2;
        if (both) edge = dy > 0 ? 'top' : 'bottom';
      }
      if (!active || !edge) return;
      const pullingPastEnd = (edge === 'top' && dy > 0) || (edge === 'bottom' && dy < 0);
      if (!pullingPastEnd) {
        el.style.transform = '';
        return;
      }
      if (e.cancelable) e.preventDefault();
      const shift = Math.sign(dy) * Math.min(MAX, Math.abs(dy) * RESIST);
      el.style.transform = `translate3d(0, ${shift}px, 0)`;
    };

    const onEnd = () => {
      if (el && el.style.transform) reset();
      else {
        active = false;
        decided = false;
      }
    };

    document.addEventListener('touchstart', onStart, { passive: true });
    document.addEventListener('touchmove', onMove, { passive: false });
    document.addEventListener('touchend', onEnd, { passive: true });
    document.addEventListener('touchcancel', onEnd, { passive: true });
    document.documentElement.style.overscrollBehaviorY = 'none';
    return () => {
      document.removeEventListener('touchstart', onStart);
      document.removeEventListener('touchmove', onMove);
      document.removeEventListener('touchend', onEnd);
      document.removeEventListener('touchcancel', onEnd);
      document.documentElement.style.overscrollBehaviorY = '';
      if (el) {
        el.style.transform = '';
        el.style.transition = '';
      }
    };
  }, [selector]);
}
