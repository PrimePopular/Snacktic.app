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
  /** Posts: who wrote it, and the full text. */
  author?: { name: string; avatarUrl?: string | null; official?: boolean };
  body?: string;
  /** Posts that answer another post: that post, shown small underneath. */
  quote?: { name: string; body?: string; imageUrl?: string | null; avatarUrl?: string | null };
  /** Kept so older callers compile; the card now follows the app theme. */
  colors?: [string, string];
}

const W = 1080;
const M = 56;
const IW = W - M * 2;
const MAX_PIC = 1500;

function wrap(ctx: CanvasRenderingContext2D, text: string, width: number, max: number): string[] {
  const lines: string[] = [];
  for (const para of text.split(/\n+/)) {
    let cur = '';
    for (const w of para.split(/\s+/).filter(Boolean)) {
      const t = cur ? `${cur} ${w}` : w;
      if (ctx.measureText(t).width > width && cur) { lines.push(cur); cur = w; } else cur = t;
    }
    if (cur) lines.push(cur);
  }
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

function themeColors() {
  const cs = getComputedStyle(document.documentElement);
  const v = (name: string, fb: string) => cs.getPropertyValue(name).trim() || fb;
  const dark = document.documentElement.dataset.theme === 'dark';
  return {
    bg: dark ? '#000000' : v('--bg-page', '#fbf3e6'),
    surface: dark ? '#111111' : v('--bg-surface', '#fdf0de'),
    text: dark ? '#f5ece0' : v('--text-primary', '#35231f'),
    sub: dark ? '#b9aea0' : v('--text-secondary', '#6b5750'),
    line: dark ? '#2a2a2a' : 'rgba(53,35,31,0.16)',
    accent: '#ff8a3d',
  };
}

/** Snacktic printed into the picture itself, so cropping the footer off does not remove it. */
function stamp(ctx: CanvasRenderingContext2D, logo: HTMLImageElement | null, x: number, y: number, w: number, h: number): void {
  ctx.save();
  ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip();
  // A faint mark across the middle.
  ctx.globalAlpha = 0.16; ctx.fillStyle = '#ffffff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.translate(x + w / 2, y + h / 2); ctx.rotate(-0.22);
  ctx.font = `800 ${Math.max(44, Math.min(w / 6, 150))}px "Space Grotesk", system-ui, sans-serif`;
  ctx.shadowColor = 'rgba(0,0,0,0.45)'; ctx.shadowBlur = 6;
  ctx.fillText('Snacktic', 0, 0);
  ctx.restore();
  // A clear mark in the corner.
  ctx.save(); ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip();
  const s = Math.max(30, Math.min(w / 14, 52));
  ctx.font = `800 ${s}px "Space Grotesk", system-ui, sans-serif`;
  const label = 'snacktic.com'; const tw = ctx.measureText(label).width; const pad = s * 0.5; const ls = logo ? s * 1.5 : 0;
  const bx = x + w - tw - ls - pad * 3; const by = y + h - s * 1.3 - pad;
  ctx.fillStyle = 'rgba(0,0,0,0.5)'; ctx.beginPath(); ctx.roundRect(bx, by, tw + ls + pad * 2, s * 1.3, s * 0.65); ctx.fill();
  if (logo) ctx.drawImage(logo, bx + pad * 0.6, by + s * 0.1, s * 1.1, s * 1.1);
  ctx.fillStyle = '#ffffff'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.fillText(label, bx + pad + ls * 0.85, by + s * 0.68);
  ctx.restore();
}

const BODY = '500 44px "DM Sans", system-ui, sans-serif';
const HEAD = '800 62px "Space Grotesk", system-ui, sans-serif';

/** Draws the card the way it looks in the feed: the person, the words, the picture in its own shape, the post it answers, and the Snacktic tag. */
export async function makeCard(spec: CardSpec): Promise<Blob | null> {
  try { await Promise.all([document.fonts?.load('800 60px "Space Grotesk"'), document.fonts?.load('500 40px "DM Sans"'), document.fonts?.load('700 40px "DM Sans"')]); } catch { /* system fonts are fine */ }
  const t = themeColors();
  const [img, logo, avatar, qimg, qavatar] = await Promise.all([
    spec.imageUrl ? loadImage(spec.imageUrl) : Promise.resolve(null),
    loadImage('/images/logo-mark.png'),
    spec.author?.avatarUrl ? loadImage(spec.author.avatarUrl) : Promise.resolve(null),
    spec.quote?.imageUrl ? loadImage(spec.quote.imageUrl) : Promise.resolve(null),
    spec.quote?.avatarUrl ? loadImage(spec.quote.avatarUrl) : Promise.resolve(null),
  ]);
  const probe = document.createElement('canvas').getContext('2d');
  if (!probe) return null;
  const isPost = spec.kind === 'Post';
  const bodyText = isPost ? (spec.body ?? '') : '';
  const picBox = (() => {
    if (!img) return null;
    let w = IW; let h = (img.height / img.width) * w;
    if (h > MAX_PIC) { h = MAX_PIC; w = (img.width / img.height) * h; }
    return { w, h, x: M + (IW - w) / 2 };
  })();
  const qpic = qimg ? { h: Math.min(360, (qimg.height / qimg.width) * (IW - 64)) } : null;

  // One pass to measure, one to draw.
  const run = (ctx: CanvasRenderingContext2D, draw: boolean): number => {
    let y = 56;
    const text = (str: string, x: number, yy: number, font: string, color: string) => { if (draw) { ctx.font = font; ctx.fillStyle = color; ctx.textBaseline = 'alphabetic'; ctx.fillText(str, x, yy); } };
    const pic = () => {
      if (!picBox || !img) return;
      if (draw) { ctx.save(); ctx.beginPath(); ctx.roundRect(picBox.x, y, picBox.w, picBox.h, 28); ctx.clip(); ctx.drawImage(img, picBox.x, y, picBox.w, picBox.h); ctx.restore(); stamp(ctx, logo, picBox.x, y, picBox.w, picBox.h); }
      y += picBox.h + 36;
    };
    // Who: the person for a post, the kind of thing for everything else.
    if (spec.author) {
      const r = 48;
      if (draw) {
        ctx.save(); ctx.beginPath(); ctx.arc(M + r, y + r, r, 0, Math.PI * 2); ctx.clip();
        if (avatar) ctx.drawImage(avatar, M, y, r * 2, r * 2);
        else if (spec.author.official && logo) { ctx.fillStyle = t.surface; ctx.fillRect(M, y, r * 2, r * 2); ctx.drawImage(logo, M + 8, y + 8, r * 2 - 16, r * 2 - 16); }
        else { ctx.fillStyle = t.accent; ctx.fillRect(M, y, r * 2, r * 2); }
        ctx.restore();
        if (!avatar && !spec.author.official) { ctx.font = '800 48px "Space Grotesk", system-ui, sans-serif'; ctx.fillStyle = '#35231f'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(spec.author.name.charAt(0).toUpperCase(), M + r, y + r + 2); ctx.textAlign = 'left'; }
      }
      text(spec.author.name, M + r * 2 + 28, y + r + 14, '800 52px "Space Grotesk", system-ui, sans-serif', t.text);
      y += r * 2 + 36;
    } else {
      ctx.font = '700 36px "DM Sans", system-ui, sans-serif';
      const cw = ctx.measureText(spec.kind).width + 48;
      if (draw) { ctx.fillStyle = t.accent; ctx.beginPath(); ctx.roundRect(M, y, cw, 64, 32); ctx.fill(); ctx.fillStyle = '#35231f'; ctx.textBaseline = 'middle'; ctx.fillText(spec.kind, M + 24, y + 33); }
      y += 64 + 32;
    }
    if (isPost) {
      ctx.font = BODY;
      const lines = wrap(ctx, bodyText, IW, 14);
      lines.forEach((l, k) => text(l, M, y + 44 + k * 62, BODY, t.text));
      if (lines.length) y += lines.length * 62 + 20;
      pic();
    } else {
      pic();
      ctx.font = HEAD;
      const tl = wrap(ctx, spec.title, IW, 4);
      tl.forEach((l, k) => text(l, M, y + 52 + k * 76, HEAD, t.text));
      y += tl.length * 76 + 16;
      ctx.font = BODY;
      for (const line of (spec.lines ?? []).filter(Boolean).slice(0, 3)) {
        const ls = wrap(ctx, line, IW, 2);
        ls.forEach((l, k) => text(l, M, y + 40 + k * 56, BODY, t.sub));
        y += ls.length * 56 + 8;
      }
      y += 12;
    }
    if (spec.quote) {
      const q = spec.quote; const qx = M; const inner = IW - 64;
      ctx.font = BODY;
      const ql = q.body ? wrap(ctx, q.body, inner, 4) : [];
      const hh = 36 + 64 + 12 + ql.length * 56 + (ql.length ? 12 : 0) + (qpic ? qpic.h + 20 : 0) + 24;
      if (draw) { ctx.fillStyle = t.surface; ctx.beginPath(); ctx.roundRect(qx, y, IW, hh, 28); ctx.fill(); ctx.strokeStyle = t.line; ctx.lineWidth = 2; ctx.stroke(); }
      let qy = y + 36;
      if (draw) {
        ctx.save(); ctx.beginPath(); ctx.arc(qx + 32 + 32, qy + 32, 32, 0, Math.PI * 2); ctx.clip();
        if (qavatar) ctx.drawImage(qavatar, qx + 32, qy, 64, 64); else { ctx.fillStyle = t.accent; ctx.fillRect(qx + 32, qy, 64, 64); }
        ctx.restore();
        if (!qavatar) { ctx.font = '800 32px "Space Grotesk", system-ui, sans-serif'; ctx.fillStyle = '#35231f'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(q.name.charAt(0).toUpperCase(), qx + 64, qy + 34); ctx.textAlign = 'left'; }
      }
      text(q.name, qx + 120, qy + 44, '700 40px "DM Sans", system-ui, sans-serif', t.text);
      qy += 64 + 12;
      ql.forEach((l, k) => text(l, qx + 32, qy + 40 + k * 56, BODY, t.text));
      qy += ql.length * 56 + (ql.length ? 12 : 0);
      if (qpic && qimg && draw) {
        ctx.save(); ctx.beginPath(); ctx.roundRect(qx + 32, qy, inner, qpic.h, 20); ctx.clip();
        const sc = Math.max(inner / qimg.width, qpic.h / qimg.height);
        ctx.drawImage(qimg, qx + 32 + (inner - qimg.width * sc) / 2, qy + (qpic.h - qimg.height * sc) / 2, qimg.width * sc, qimg.height * sc);
        ctx.restore();
        stamp(ctx, logo, qx + 32, qy, inner, qpic.h);
      }
      y += hh + 36;
    }
    // The Snacktic tag.
    if (draw) { ctx.fillStyle = t.line; ctx.fillRect(M, y, IW, 2); }
    y += 28;
    if (draw) {
      if (logo) ctx.drawImage(logo, M, y, 72, 72);
      ctx.font = '800 44px "Space Grotesk", system-ui, sans-serif'; ctx.fillStyle = t.text; ctx.textBaseline = 'alphabetic'; ctx.fillText('Snacktic', M + (logo ? 90 : 0), y + 50);
      ctx.font = '500 36px "DM Sans", system-ui, sans-serif'; ctx.fillStyle = t.sub; ctx.textAlign = 'right'; ctx.fillText('snacktic.com', W - M, y + 48); ctx.textAlign = 'left';
    }
    y += 72 + 44;
    return y;
  };
  const height = Math.min(4200, Math.max(700, Math.ceil(run(probe, false))));
  const c = document.createElement('canvas');
  c.width = W; c.height = height;
  const ctx = c.getContext('2d');
  if (!ctx) return null;
  ctx.fillStyle = t.bg; ctx.fillRect(0, 0, W, height);
  run(ctx, true);
  return new Promise((resolve) => { try { c.toBlob((b) => resolve(b), 'image/jpeg', 0.92); } catch { resolve(null); } });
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
