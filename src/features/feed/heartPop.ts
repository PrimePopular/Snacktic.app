/** A small heart that pops up in the middle of the screen with a word, so a tap on the heart clearly means "saved". */
export function heartPop(saved: boolean, hint = ''): void {
  if (typeof document === 'undefined') return;
  document.querySelectorAll('.heart-pop').forEach((n) => n.remove());
  const el = document.createElement('div');
  el.className = `heart-pop${saved ? '' : ' heart-pop--off'}`;
  el.setAttribute('role', 'status');
  el.innerHTML = `<svg viewBox="0 0 24 24" width="56" height="56" aria-hidden="true"><path d="M12 21s-7.5-4.6-9.6-9.2C.8 8.3 2.7 4.5 6.4 4.5c2 0 3.7 1.1 4.6 2.7h2c.9-1.6 2.6-2.7 4.6-2.7 3.7 0 5.6 3.8 4 7.3C19.5 16.4 12 21 12 21Z" fill="${saved ? '#e96b73' : 'none'}" stroke="#e96b73" stroke-width="2" stroke-linejoin="round"/></svg><strong></strong><span></span>`;
  (el.querySelector('strong') as HTMLElement).textContent = saved ? 'Saved' : 'Removed';
  (el.querySelector('span') as HTMLElement).textContent = saved ? hint : '';
  (document.querySelector('dialog[open]') ?? document.body).appendChild(el);
  window.setTimeout(() => el.remove(), 1700);
}
