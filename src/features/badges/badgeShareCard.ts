/** A picture card of a badge (1080 x 1350) to send to friends. It shows the badge and its name, never how it was earned. */
import { shareContent } from '../feed/share';

export async function makeBadgeCard(name: string, emoji: string, color: string): Promise<Blob | null> {
  const W = 1080;
  const H = 1350;
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const ctx = c.getContext('2d');
  if (!ctx) return null;
  const g = ctx.createLinearGradient(0, 0, W, H);
  g.addColorStop(0, '#2a1a15'); g.addColorStop(1, '#3d2219');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  const glow = ctx.createRadialGradient(W / 2, 560, 40, W / 2, 560, 520);
  glow.addColorStop(0, `${color}aa`); glow.addColorStop(1, `${color}00`);
  ctx.fillStyle = glow; ctx.fillRect(0, 0, W, H);
  // the medal
  const mg = ctx.createRadialGradient(W / 2 - 80, 440, 40, W / 2, 560, 300);
  mg.addColorStop(0, '#ffffff'); mg.addColorStop(0.25, color); mg.addColorStop(1, '#00000055');
  ctx.beginPath(); ctx.arc(W / 2, 560, 290, 0, Math.PI * 2); ctx.fillStyle = mg; ctx.fill();
  ctx.lineWidth = 14; ctx.strokeStyle = 'rgba(255,255,255,.55)'; ctx.stroke();
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.font = '300px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif';
  ctx.fillStyle = '#fff'; ctx.fillText(emoji, W / 2, 575);
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = '#fff3e2';
  ctx.font = '800 110px "Space Grotesk", system-ui, sans-serif';
  ctx.fillText(name, W / 2, 1010, W - 120);
  ctx.font = '600 48px "DM Sans", system-ui, sans-serif';
  ctx.fillStyle = '#ffd9b8';
  ctx.fillText('A Snacktic badge', W / 2, 1090);
  ctx.font = '800 44px "Space Grotesk", system-ui, sans-serif';
  ctx.fillText('Find yours on Snacktic', W / 2, H - 80);
  return new Promise((resolve) => { try { c.toBlob((b) => resolve(b), 'image/jpeg', 0.9); } catch { resolve(null); } });
}

export async function shareBadge(name: string, emoji: string, color: string): Promise<'shared' | 'copied' | 'failed'> {
  const text = `I earned the ${name} badge on Snacktic ${emoji}`;
  try {
    const blob = await makeBadgeCard(name, emoji, color);
    if (blob && typeof navigator.canShare === 'function') {
      const file = new File([blob], 'badge.jpg', { type: 'image/jpeg' });
      if (navigator.canShare({ files: [file] })) {
        await navigator.share({ files: [file], title: `${name} badge`, text: `${text}\n${window.location.origin}` });
        return 'shared';
      }
    }
  } catch (e) {
    if (e instanceof DOMException && e.name === 'AbortError') return 'shared';
  }
  return shareContent(`${name} badge`, text);
}
