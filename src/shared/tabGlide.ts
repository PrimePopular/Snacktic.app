/**
 * One sliding pill behind the chosen tab. When another tab is chosen the pill glides across to it (passing the tabs in between),
 * instead of the highlight popping on and off. Works for the bottom bar and for every tab row or two-way switch.
 * Pure feel: the tabs themselves still do exactly what they did.
 */
const GROUPS = '.app-nav__list, .market-tabs, .segmented';
const ACTIVE = "[aria-current='page'], [aria-selected='true'], [aria-pressed='true'], .market-tab--on";

function place(group: HTMLElement): void {
  let pill = group.querySelector<HTMLElement>(':scope > .glide-pill');
  const active = group.querySelector<HTMLElement>(ACTIVE);
  if (!active) {
    pill?.remove();
    return;
  }
  // In the bottom bar the pill sits behind the icon, not behind the whole link.
  const target = active.querySelector<HTMLElement>('.app-nav__icon') ?? active;
  const g = group.getBoundingClientRect();
  const t = target.getBoundingClientRect();
  if (t.width === 0 || t.height === 0) return;
  const fresh = !pill;
  if (!pill) {
    pill = document.createElement('span');
    pill.className = 'glide-pill';
    pill.setAttribute('aria-hidden', 'true');
    group.prepend(pill);
    group.classList.add('has-glide');
  }
  const x = t.left - g.left + group.scrollLeft;
  const y = t.top - g.top + group.scrollTop;
  pill.style.width = `${t.width}px`;
  pill.style.height = `${t.height}px`;
  pill.style.transform = `translate(${x}px, ${y}px)`;
  pill.style.setProperty('--glide-color', getComputedStyle(active).getPropertyValue('--glide-color') || '');
  if (fresh) {
    // First appearance: put it in place without travelling from the corner.
    pill.style.transition = 'none';
    void pill.offsetWidth;
    pill.style.transition = '';
  }
}

export function initTabGlide(): void {
  if (typeof document === 'undefined') return;
  let queued = false;
  const run = () => {
    queued = false;
    document.querySelectorAll<HTMLElement>(GROUPS).forEach(place);
  };
  const schedule = () => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(run);
  };
  new MutationObserver(schedule).observe(document.body, {
    subtree: true,
    childList: true,
    attributes: true,
    attributeFilter: ['aria-selected', 'aria-pressed', 'aria-current', 'class'],
  });
  window.addEventListener('resize', schedule);
  window.addEventListener('load', schedule);
  document.fonts?.ready.then(schedule).catch(() => undefined);
  schedule();
}
