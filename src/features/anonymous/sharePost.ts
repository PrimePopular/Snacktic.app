import type { AnonPost } from './anonymousService';

/** Draws one anonymous post as a picture card, so a share looks like the app and not like plain text. */
function drawCard(post: AnonPost): Promise<Blob | null> {
  const W = 1080;
  const pad = 80;
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) return Promise.resolve(null);
  const font = (size: number, weight = 500) => `${weight} ${size}px "DM Sans", "Segoe UI", system-ui, sans-serif`;
  let body = post.body.trim();
  if (body.length > 420) body = `${body.slice(0, 420).trimEnd()}…`;
  // Work out the lines first, so the card is exactly as tall as it needs to be.
  ctx.font = font(46);
  const lines: string[] = [];
  for (const para of body.split('\n')) {
    let line = '';
    for (const word of para.split(/\s+/)) {
      const test = line ? `${line} ${word}` : word;
      if (ctx.measureText(test).width > W - pad * 2 && line) { lines.push(line); line = word; } else line = test;
    }
    lines.push(line);
  }
  const lineH = 66;
  const H = Math.max(720, 330 + lines.length * lineH + 200);
  canvas.width = W;
  canvas.height = H;
  const g = ctx.createLinearGradient(0, 0, W, H);
  g.addColorStop(0, '#1b1530');
  g.addColorStop(1, '#3a2459');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  // A few stars.
  ctx.fillStyle = 'rgba(255,255,255,0.8)';
  for (let i = 0; i < 40; i += 1) {
    const x = (i * 197) % W;
    const y = (i * 331) % H;
    ctx.beginPath();
    ctx.arc(x, y, i % 5 === 0 ? 3 : 1.6, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = '#ffb347';
  ctx.font = font(34, 800);
  ctx.fillText('ANONYMOUS NIGHTS', pad, 120);
  ctx.fillStyle = '#fff3e2';
  ctx.font = font(46);
  lines.forEach((l, i) => ctx.fillText(l, pad, 230 + i * lineH));
  const y = 230 + lines.length * lineH + 60;
  ctx.fillStyle = '#c9bde0';
  ctx.font = font(34, 700);
  ctx.fillText(post.penName ?? 'Anonymous', pad, y);
  ctx.font = font(30);
  ctx.fillText('Snacktic · read more on the app', pad, H - 70);
  return new Promise((resolve) => canvas.toBlob((b) => resolve(b), 'image/png'));
}

/** Shares a post as a picture where the phone allows it, otherwise as text with the link. */
export async function shareAnonPost(post: AnonPost): Promise<'shared' | 'copied' | 'failed'> {
  const url = `${window.location.origin}${window.location.pathname}#/anonymous`;
  const text = `Someone shared this on Snacktic's Anonymous nights. Read more: ${url}`;
  try {
    const blob = await drawCard(post);
    const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
    if (blob && nav.canShare) {
      const file = new File([blob], 'anonymous-night.png', { type: 'image/png' });
      if (nav.canShare({ files: [file] })) {
        await navigator.share({ files: [file], text });
        return 'shared';
      }
    }
    if (navigator.share) {
      await navigator.share({ title: 'Anonymous nights', text, url });
      return 'shared';
    }
    await navigator.clipboard.writeText(`${post.body.slice(0, 200)}\n\n${text}`);
    return 'copied';
  } catch (e) {
    if (e instanceof DOMException && e.name === 'AbortError') return 'shared';
    return 'failed';
  }
}
