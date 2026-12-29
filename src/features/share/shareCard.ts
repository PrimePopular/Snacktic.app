/**
 * Picture cards for sharing. Anything shared outside Snacktic (an event, a place, a shop, a post, a reward, a game score) is drawn as one
 * 1080 x 1350 picture with the Snacktic mark and name on it, then sent with the phone's share sheet. Phones and browsers that cannot send a
 * picture straight to another app (most computers) get a preview with "Download picture" and "Copy link" instead, so the card is never lost.
 */
import { shareContent } from '../feed/share';
import { showShareCardPreview } from './shareCardStore';

export interface CardSpec {
  kind: 'Event' | 'Place' | 'Shop' | 'Post' | 'Reward' | 'Game' | 'News';
  title: string;
  /** Short lines under the title, such as a date, an address or a price. */
  lines?: string[];
  imageUrl?: string | null;
  /** Colours behind the picture, or on their own when there is no picture. */
  colors?: [string, string];
}

const W = 1080;
const H = 1350;
const PAD = 80;
const COLORS: Record<CardSpec['kind'], [string, string]> = {
  Event: ['#ff8a3d', '#a24fd8'], Place: ['#1f8f6b', '#2b4fd8'], Shop: ['#e2543b', '#8a2be2'], Post: ['#3a2459', '#1b1530'], Reward: ['#f5a524', '#d8389a'], Game: ['#2b4fd8', '#7a2bd8'], News: ['#0f6b8f', '#1b2f6b'],
};

function wrap(ctx: CanvasRenderingContext2D, text: string, width: number, max: number): string[] {
  const lines: string[] = [];
  let cur = '';
  for (const w of text.split(/\s+/).filter(Boolean)) {
    const t = cur ? `${cur} ${w}` : w;
    if (ctx.measureText(t).width > width && cur) { lines.push(cur); cur = w; } else cur = t;
  }
  if (cur) lines.push(cur);
  if (lines.length > max) { const cut = lines.slice(0, max); cut[max - 1] = `${cut[max - 1].replace(/[\s.,;:!?-]+$/, '')}…`; return cut; }
  return lines;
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

export async function makeCard(spec: CardSpec): Promise<Blob | null> {
  try { await Promise.all([document.fonts?.load('800 80px "Space Grotesk"'), document.fonts?.load('600 40px "DM Sans"')]); } catch { /* system fonts are fine */ }
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const ctx = c.getContext('2d');
  if (!ctx) return null;
  const [c1, c2] = spec.colors ?? COLORS[spec.kind];
  const g = ctx.createLinearGradient(0, 0, W, H);
  g.addColorStop(0, c1); g.addColorStop(1, c2);
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  const [img, logo] = await Promise.all([spec.imageUrl ? loadImage(spec.imageUrl) : Promise.resolve(null), loadImage('/images/logo-mark.png')]);
  if (img) {
    const s = Math.max(W / img.width, H / img.height);
    ctx.drawImage(img, (W - img.width * s) / 2, (H - img.height * s) / 2, img.width * s, img.height * s);
  }
  const shade = ctx.createLinearGradient(0, H * 0.3, 0, H);
  shade.addColorStop(0, 'rgba(0,0,0,0)'); shade.addColorStop(1, 'rgba(0,0,0,0.85)');
  ctx.fillStyle = shade; ctx.fillRect(0, 0, W, H);

  // What it is, top left.
  ctx.font = '700 38px "DM Sans", system-ui, sans-serif';
  const chip = spec.kind;
  const cw = ctx.measureText(chip).width + 56;
  ctx.fillStyle = 'rgba(0,0,0,0.45)';
  ctx.beginPath(); ctx.roundRect(PAD, 70, cw, 70, 35); ctx.fill();
  ctx.fillStyle = '#fff'; ctx.textBaseline = 'middle'; ctx.fillText(chip, PAD + 28, 106);

  // Title and lines, bottom left.
  ctx.textBaseline = 'alphabetic';
  ctx.font = '800 88px "Space Grotesk", system-ui, sans-serif';
  const title = wrap(ctx, spec.title, W - PAD * 2, 4);
  ctx.font = '600 44px "DM Sans", system-ui, sans-serif';
  const extra = (spec.lines ?? []).filter(Boolean).slice(0, 3).flatMap((l) => wrap(ctx, l, W - PAD * 2, 2));
  const footerTop = H - 190;
  const lastExtra = footerTop - 50;
  const lastTitle = extra.length > 0 ? lastExtra - (extra.length - 1) * 58 - 90 : footerTop - 60;
  ctx.fillStyle = '#fff'; ctx.font = '800 88px "Space Grotesk", system-ui, sans-serif';
  title.forEach((l, k) => ctx.fillText(l, PAD, lastTitle - (title.length - 1 - k) * 98));
  ctx.font = '600 44px "DM Sans", system-ui, sans-serif'; ctx.fillStyle = 'rgba(255,255,255,0.92)';
  extra.forEach((l, k) => ctx.fillText(l, PAD, lastExtra - (extra.length - 1 - k) * 58));

  // Snacktic, bottom left, on every card.
  ctx.fillStyle = 'rgba(255,255,255,0.35)'; ctx.fillRect(PAD, footerTop + 10, W - PAD * 2, 2);
  if (logo) ctx.drawImage(logo, PAD, footerTop + 50, 96, 96);
  ctx.fillStyle = '#fff'; ctx.font = '800 56px "Space Grotesk", system-ui, sans-serif';
  ctx.fillText('Snacktic', PAD + (logo ? 116 : 0), footerTop + 92);
  ctx.font = '600 36px "DM Sans", system-ui, sans-serif'; ctx.fillStyle = '#ffd9b8';
  ctx.fillText('Find it on snacktic.com', PAD + (logo ? 116 : 0), footerTop + 140);
  return new Promise((resolve) => { try { c.toBlob((b) => resolve(b), 'image/jpeg', 0.9); } catch { resolve(null); } });
}

/** Shares the picture card. Falls back to a preview (download and copy) when this device cannot send a picture to another app. */
export async function shareCard(spec: CardSpec, text: string, link?: string): Promise<'shared' | 'copied' | 'failed' | 'preview'> {
  const url = link ?? window.location.origin;
  const blob = await makeCard(spec);
  if (!blob) return shareContent(spec.title, text, link);
  try {
    if (typeof navigator.canShare === 'function') {
      const file = new File([blob], 'snacktic.jpg', { type: 'image/jpeg' });
      if (navigator.canShare({ files: [file] })) {
        await navigator.share({ files: [file], title: spec.title, text: `${text}\n${url}` });
        return 'shared';
      }
    }
  } catch (e) {
    if (e instanceof DOMException && e.name === 'AbortError') return 'shared';
  }
  showShareCardPreview({ blob, title: spec.title, text, link: url });
  return 'preview';
}
