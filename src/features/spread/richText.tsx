import { Fragment } from 'react';
import type { CSSProperties, ReactNode } from 'react';

/**
 * Posts stay plain text in the database. Style lives inside the text:
 *   {{a=c,f=f2}} on the first line = alignment (l, c, r) and a colour frame
 *   **bold**     = bold
 *   [[2:words]]  = colour number 2
 * Older posts have none of this and look exactly as before.
 */
export type Align = 'l' | 'c' | 'r';
export interface Frame { id: string; name: string; bg: string; fg: string; shop?: string }

export const FRAMES: Frame[] = [
  { id: 'f1', name: 'Sunset', bg: 'linear-gradient(135deg, #ff8a3d, #e8456b)', fg: '#ffffff' },
  { id: 'f2', name: 'Ocean', bg: 'linear-gradient(135deg, #1d5fd8, #1ec0b0)', fg: '#ffffff' },
  { id: 'f3', name: 'Forest', bg: 'linear-gradient(135deg, #0f6b4a, #8bd43a)', fg: '#ffffff' },
  { id: 'f4', name: 'Night', bg: 'linear-gradient(135deg, #12121a, #4a2f9a)', fg: '#ffffff' },
  { id: 'f5', name: 'Rose', bg: 'linear-gradient(135deg, #ffd9e2, #ffb3c7)', fg: '#5a1230' },
  { id: 'f6', name: 'Paper', bg: '#fbf3e6', fg: '#35231f' },
  // Bought in Rewards > Style > Post colours.
  { id: 'f7', name: 'Sakura', bg: 'linear-gradient(135deg, #ffe3ee, #ffb7d0 60%, #ff9bbd)', fg: '#5a1230', shop: 'pframe-sakura' },
  { id: 'f8', name: 'Fresh mint', bg: 'linear-gradient(135deg, #d6f7e3, #8fe3b4)', fg: '#0d3b25', shop: 'pframe-mint' },
  { id: 'f9', name: 'Sunburst', bg: 'repeating-conic-gradient(from 0deg at 50% 60%, #ffd23f 0 10deg, #ffb703 10deg 20deg)', fg: '#3b2300', shop: 'pframe-sunburst' },
  { id: 'f10', name: 'Midnight', bg: 'radial-gradient(circle at 20% 15%, #3b2a8a, #0b0b1f 70%)', fg: '#f3efff', shop: 'pframe-midnight' },
  { id: 'f11', name: 'Ink', bg: '#111111', fg: '#ffffff', shop: 'pframe-ink' },
  { id: 'f12', name: 'Gold', bg: 'linear-gradient(135deg, #f9e08a, #d9a21b 55%, #fbe9a0)', fg: '#3b2a00', shop: 'pframe-gold' },
];
export const COLORS = ['#ff8a3d', '#1c9d62', '#2b6fd8', '#e8456b', '#7a3fd8'];

const HEAD = /^\{\{([a-z0-9=,]*)\}\}\n?/;

export interface Parsed { align: Align; frame: Frame | null; text: string; poll: string[] }

const POLL_MARK = '\n[[poll]]\n';
/** Splits the poll off the end of a post. `block` is the exact text to put back after an edit. */
export function splitPoll(body: string): { main: string; options: string[]; block: string } {
  const i = body.indexOf(POLL_MARK);
  if (i < 0) return { main: body, options: [], block: '' };
  const options = body.slice(i + POLL_MARK.length).split('\n').map((l) => l.trim()).filter(Boolean);
  if (options.length < 2) return { main: body, options: [], block: '' };
  return { main: body.slice(0, i), options: options.slice(0, 4), block: body.slice(i) };
}
export const pollBlock = (options: string[]): string => `${POLL_MARK}${options.map((o) => o.trim()).join('\n')}`;

export function parsePost(full: string): Parsed {
  const sp = splitPoll(full);
  const body = sp.main;
  const m = body.match(HEAD);
  let align: Align = 'l';
  let frame: Frame | null = null;
  if (m) {
    for (const part of m[1].split(',')) {
      const [k, v] = part.split('=');
      if (k === 'a' && (v === 'c' || v === 'r' || v === 'l')) align = v;
      if (k === 'f') frame = FRAMES.find((f) => f.id === v) ?? null;
    }
  }
  return { align, frame, text: m ? body.slice(m[0].length) : body, poll: sp.options };
}

export function headerFor(align: Align, frame: string | null): string {
  const parts = [align !== 'l' ? `a=${align}` : '', frame ? `f=${frame}` : ''].filter(Boolean);
  return parts.length ? `{{${parts.join(',')}}}\n` : '';
}

/** The words with every bit of style taken out, for places that show plain text. */
export function plainText(body: string): string {
  return parsePost(body).text.replace(/\[\[[1-5]:([\s\S]*?)\]\]/g, '$1').replace(/\*\*([\s\S]*?)\*\*/g, '$1');
}

/** Same short form as the server sees, so the word count stays honest. */
export function hasStyle(body: string): boolean {
  return HEAD.test(body) || /\*\*[\s\S]+?\*\*|\[\[[1-5]:/.test(body);
}

const TOKEN = /(\*\*[^*]+?\*\*|\[\[[1-5]:[\s\S]+?\]\])/g;
const URL_RE = /(https?:\/\/[^\s<>"]+[^\s<>".,;:!?)\]])/g;
/** Web addresses become tappable links, shown short like on X: no https://, cut after 28 characters. */
function withLinks(text: string): ReactNode {
  return text.split(URL_RE).map((part, i) => {
    if (i % 2 === 0) return <Fragment key={i}>{part}</Fragment>;
    const shown = part.replace(/^https?:\/\/(www\.)?/, '');
    return <a key={i} className="sp-link" href={part} target="_blank" rel="noopener noreferrer nofollow ugc" onClick={(e) => e.stopPropagation()}>{shown.length > 28 ? `${shown.slice(0, 27)}…` : shown}</a>;
  });
}
export function renderInline(text: string): ReactNode {
  return text.split(TOKEN).map((part, i) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) return <strong key={i}>{renderInline(part.slice(2, -2))}</strong>;
    const c = part.match(/^\[\[([1-5]):([\s\S]+)\]\]$/);
    if (c) return <span key={i} style={{ color: COLORS[Number(c[1]) - 1], fontWeight: 600 }}>{renderInline(c[2])}</span>;
    return <Fragment key={i}>{withLinks(part)}</Fragment>;
  });
}

const ALIGN: Record<Align, CSSProperties['textAlign']> = { l: 'left', c: 'center', r: 'right' };

/** A post's words: styled, aligned, and on a colour frame when it has one and no picture. */
export function RichBody({ body, hasPictures }: { body: string; hasPictures: boolean }) {
  const p = parsePost(body);
  if (!p.text) return null;
  if (p.frame && !hasPictures) {
    return (
      <div className="sp-frame" style={{ background: p.frame.bg, color: p.frame.fg, textAlign: ALIGN[p.align === 'l' ? 'c' : p.align] }}>
        <p>{renderInline(p.text)}</p>
      </div>
    );
  }
  const short = !hasPictures && p.text.length <= 90 && !/https?:\/\//.test(p.text);
  return <p className={`sp-post__body${short ? ' sp-post__body--short' : ''}`} style={{ textAlign: ALIGN[p.align] }}>{renderInline(p.text)}</p>;
}

/** The first YouTube address in a post, if any. */
export function firstYoutube(text: string): string | null {
  const m = text.match(/https?:\/\/(?:www\.|m\.)?(?:youtube\.com\/(?:watch\?v=|shorts\/)|youtu\.be\/)[\w-]{11}[^\s]*/);
  return m ? m[0] : null;
}
