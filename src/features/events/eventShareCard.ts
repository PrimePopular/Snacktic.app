/** Makes a picture card of an event (1080 x 1350) to send to friends, and shares it. Falls back to plain text. */
import { shareContent } from '../feed/share';
import type { EventItem } from './events.types';

function wrap(ctx: CanvasRenderingContext2D, text: string, width: number, max: number): string[] {
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let cur = '';
  for (const w of words) {
    const t = cur ? `${cur} ${w}` : w;
    if (ctx.measureText(t).width > width && cur) { lines.push(cur); cur = w; } else cur = t;
  }
  if (cur) lines.push(cur);
  return lines.slice(0, max);
}

function loadImage(url: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = url;
  });
}

export async function makeEventCard(event: EventItem, imageUrl: string | null, when: string): Promise<Blob | null> {
  const W = 1080;
  const H = 1350;
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const ctx = c.getContext('2d');
  if (!ctx) return null;
  const g = ctx.createLinearGradient(0, 0, W, H);
  g.addColorStop(0, '#ff8a3d'); g.addColorStop(1, '#a24fd8');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  const img = imageUrl ? await loadImage(imageUrl) : null;
  if (img) {
    const s = Math.max(W / img.width, H / img.height);
    ctx.drawImage(img, (W - img.width * s) / 2, (H - img.height * s) / 2, img.width * s, img.height * s);
  }
  const shade = ctx.createLinearGradient(0, H * 0.35, 0, H);
  shade.addColorStop(0, 'rgba(0,0,0,0)'); shade.addColorStop(1, 'rgba(0,0,0,0.82)');
  ctx.fillStyle = shade; ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = '#fff'; ctx.textBaseline = 'alphabetic';
  ctx.font = '800 92px "Space Grotesk", system-ui, sans-serif';
  const title = wrap(ctx, event.name, W - 160, 3);
  let y = H - 330 - (title.length - 1) * 100;
  for (const l of title) { ctx.fillText(l, 80, y); y += 100; }
  ctx.font = '600 46px "DM Sans", system-ui, sans-serif';
  ctx.fillText(when, 80, y + 10);
  if (event.locationText) ctx.fillText(wrap(ctx, event.locationText, W - 160, 1)[0], 80, y + 70);
  ctx.font = '800 40px "Space Grotesk", system-ui, sans-serif';
  ctx.fillStyle = '#ffd9b8';
  ctx.fillText('Come with me. Find it on Snacktic.', 80, H - 70);
  return new Promise((resolve) => { try { c.toBlob((b) => resolve(b), 'image/jpeg', 0.88); } catch { resolve(null); } });
}

/** Shares the card picture when the phone can send files, otherwise the text and link. */
export async function shareEvent(event: EventItem, imageUrl: string | null, when: string, link?: string): Promise<'shared' | 'copied' | 'failed'> {
  const text = `${event.name} · ${when}${event.locationText ? ` · ${event.locationText}` : ''}. Come with me!`;
  try {
    const blob = await makeEventCard(event, imageUrl, when);
    if (blob && typeof navigator.canShare === 'function') {
      const file = new File([blob], 'event.jpg', { type: 'image/jpeg' });
      if (navigator.canShare({ files: [file] })) {
        await navigator.share({ files: [file], title: event.name, text: `${text}\n${link ?? window.location.origin}` });
        return 'shared';
      }
    }
  } catch (e) {
    if (e instanceof DOMException && e.name === 'AbortError') return 'shared';
  }
  return shareContent(event.name, text, link);
}
