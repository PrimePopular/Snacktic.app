import { useCallback, useEffect, useState } from 'react';
import type { CSSProperties } from 'react';
import { supabase } from '../../services/database';
import { EARNED_INFO } from '../../features/badges';
import type { PublicBadge } from '../../features/badges';
import { Medal } from '../../features/gallery';
import '../../features/gallery/medal.css';

/** Everything a person can change about how their page looks. Every field is optional; unset means "the normal look". */
export interface ProfileStyle { accent?: string; font?: string; align?: string; card?: string; intro?: string; status?: string; pin?: string }

export const ACCENTS: { key: string; name: string; hex: string }[] = [
  { key: 'orange', name: 'Orange', hex: '#ff9f43' },
  { key: 'pink', name: 'Pink', hex: '#ff8fab' },
  { key: 'lilac', name: 'Lilac', hex: '#c9a7ff' },
  { key: 'mint', name: 'Mint', hex: '#7bd88f' },
  { key: 'sky', name: 'Sky', hex: '#7cc4ff' },
  { key: 'lemon', name: 'Lemon', hex: '#ffd23f' },
  { key: 'coral', name: 'Coral', hex: '#ff7f6e' },
  { key: 'sand', name: 'Sand', hex: '#e8c9a0' },
];
/** System fonts only, so nothing extra is downloaded on mobile data. */
export const FONTS: { key: string; name: string; css: string }[] = [
  { key: 'normal', name: 'Normal', css: 'var(--font-heading)' },
  { key: 'round', name: 'Round', css: 'ui-rounded, "Nunito", "Varela Round", system-ui, sans-serif' },
  { key: 'serif', name: 'Serif', css: 'Georgia, "Times New Roman", serif' },
  { key: 'mono', name: 'Mono', css: 'ui-monospace, "Cascadia Mono", Menlo, Consolas, monospace' },
  { key: 'hand', name: 'Hand', css: '"Segoe Print", "Bradley Hand", "Comic Sans MS", cursive' },
  { key: 'bold', name: 'Heavy', css: '"Arial Black", "Helvetica Neue", Impact, sans-serif' },
];
export const CARDS = [['bold', 'Bold'], ['flat', 'Flat'], ['tint', 'Tinted']] as const;
export const INTROS = [['none', 'None'], ['rise', 'Rise'], ['pop', 'Pop']] as const;

const pick = (v: unknown, list: readonly string[]): string | undefined => (typeof v === 'string' && list.includes(v) ? v : undefined);

/** Reads whatever the database sent and keeps only values we know. Anything else is dropped. */
export function parseStyle(raw: unknown): ProfileStyle {
  const o = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const status = typeof o.status === 'string' ? o.status.trim().slice(0, 60) : '';
  const pin = typeof o.pin === 'string' && /^(earned|special|gallery):[A-Za-z0-9_-]{1,60}$/.test(o.pin) ? o.pin : undefined;
  return {
    accent: pick(o.accent, ACCENTS.map((a) => a.key)), font: pick(o.font, FONTS.map((f) => f.key)), align: pick(o.align, ['center', 'left']),
    card: pick(o.card, CARDS.map((c) => c[0])), intro: pick(o.intro, INTROS.map((c) => c[0])), status: status || undefined, pin,
  };
}

/** CSS variables for the page: accent colour and the name font. */
export function styleVars(s: ProfileStyle): CSSProperties {
  const out: Record<string, string> = {};
  const a = ACCENTS.find((x) => x.key === s.accent);
  if (a) out['--pf-accent'] = a.hex;
  const f = FONTS.find((x) => x.key === s.font);
  if (f && f.key !== 'normal') out['--pf-name-font'] = f.css;
  return out as CSSProperties;
}
export const styleClasses = (s: ProfileStyle, base: string): string =>
  [base, s.card ? `${base}--${s.card}` : '', s.intro && s.intro !== 'none' ? `${base}--in-${s.intro}` : ''].filter(Boolean).join(' ');

const CHANGED = 'snacktic:style-changed';

/** My own style. Kept apart from the rest of the look, so until supabase/113 is run it simply stays empty. */
export function useMyStyle(userId: string | undefined): ProfileStyle {
  const [style, setStyle] = useState<ProfileStyle>({});
  const load = useCallback(async () => {
    if (!supabase || !userId) return;
    const { data, error } = await supabase.from('profiles').select('style').eq('id', userId).maybeSingle();
    if (!error && data) setStyle(parseStyle(data.style));
  }, [userId]);
  useEffect(() => {
    void load();
    window.addEventListener(CHANGED, load);
    return () => window.removeEventListener(CHANGED, load);
  }, [load]);
  return style;
}

export async function saveStyle(s: ProfileStyle): Promise<string | null> {
  if (!supabase) return 'The app is not connected to its database yet.';
  const { error } = await supabase.rpc('set_my_style', { p_style: s });
  if (error) return error.message.includes('set_my_style') || error.message.includes('schema') ? 'Run supabase/113_profile_style.sql first.' : error.message;
  window.dispatchEvent(new Event(CHANGED));
  return null;
}

/** The medal a person chose to show beside their name. Only shows if it is still one of their public badges. */
export function PinnedBadge({ pin, badges, size = 30 }: { pin?: string; badges: PublicBadge[]; size?: number }) {
  if (!pin) return null;
  const b = badges.find((x) => `${x.kind}:${x.ref}` === pin);
  if (!b) return null;
  const e = b.kind === 'earned' ? EARNED_INFO[b.ref as keyof typeof EARNED_INFO] : undefined;
  if (b.kind === 'earned' && !e) return null;
  const name = e?.name ?? b.name ?? 'Badge';
  return <span className="st-pin" title={name}><Medal emoji={e?.emoji ?? b.emoji ?? '🏅'} color={e?.color ?? b.color ?? '#f28c28'} seed={b.ref} size={size} label={name} /></span>;
}
