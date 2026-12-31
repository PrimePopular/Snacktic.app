import { useCallback, useEffect, useState } from 'react';
import type { CSSProperties } from 'react';
import { supabase } from '../../services/database';
import { EARNED_INFO } from '../../features/badges';
import type { PublicBadge } from '../../features/badges';
import { Medal } from '../../features/gallery';
import '../../features/gallery/medal.css';
import { CATALOG, kindOf } from '../../features/styleshop/catalog';
import '../../features/styleshop/styleshop.css';

/** What a person has put on their page from the Style shop. Every field is optional; unset means the normal look. */
export interface ProfileStyle { theme?: string; color?: string; bg?: string; frame?: string; deco?: string; layout?: string; fx?: string; post?: string; pin?: string; status?: string }

const known = (v: unknown, kind: string): string | undefined => (typeof v === 'string' && CATALOG[v] && kindOf(v) === kind ? v : undefined);

/** Reads whatever the database sent and keeps only things we know. Anything else is dropped. */
export function parseStyle(raw: unknown): ProfileStyle {
  const o = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const status = typeof o.status === 'string' ? o.status.trim().slice(0, 60) : '';
  const pin = typeof o.pin === 'string' && /^(earned|special|gallery|shop):[A-Za-z0-9_-]{1,60}$/.test(o.pin) ? o.pin : undefined;
  return {
    theme: known(o.theme, 'theme'), color: typeof o.color === 'string' && /^#[0-9a-f]{6}$/.test(o.color) ? o.color : undefined,
    bg: known(o.bg, 'background'), frame: known(o.frame, 'frame'), deco: known(o.deco, 'decoration'), layout: known(o.layout, 'layout'), fx: known(o.fx, 'effect'), post: known(o.post, 'poststyle'),
    pin, status: status || undefined,
  };
}

const short = (slug?: string): string | undefined => (slug ? slug.slice(slug.indexOf('-') + 1) : undefined);
const darkText = (hex: string): boolean => {
  const n = parseInt(hex.slice(1), 16);
  return (0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255 > 0.55;
};

/** Everything a header needs to look the part: the accent colour as CSS variables, and one data-* word per item for the stylesheet. */
export function styleAttrs(s: ProfileStyle): { style: CSSProperties; 'data-bg'?: string; 'data-frame'?: string; 'data-deco'?: string; 'data-layout'?: string; 'data-fx'?: string } {
  const hex = s.theme === 'theme-custom' ? s.color : s.theme ? CATALOG[s.theme]?.hex : undefined;
  const vars: Record<string, string> = {};
  if (hex) { vars['--pf-accent'] = hex; vars['--pf-on-accent'] = darkText(hex) ? '#35231f' : '#ffffff'; }
  return { style: vars as CSSProperties, 'data-bg': short(s.bg), 'data-frame': short(s.frame), 'data-deco': short(s.deco), 'data-layout': short(s.layout), 'data-fx': short(s.fx) };
}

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

/** The medal a person chose to show beside their name. Earned badges show only if still one of their public badges; shop badges are cosmetic. */
export function PinnedBadge({ pin, badges, size = 30 }: { pin?: string; badges: PublicBadge[]; size?: number }) {
  if (!pin) return null;
  if (pin.startsWith('shop:')) {
    const d = CATALOG[pin.slice(5)];
    if (!d || !d.emoji) return null;
    return <span className="st-pin" title={d.name}><Medal emoji={d.emoji} color={d.color ?? '#f28c28'} seed={pin} size={size} label={d.name} /></span>;
  }
  const b = badges.find((x) => `${x.kind}:${x.ref}` === pin);
  if (!b) return null;
  const e = b.kind === 'earned' ? EARNED_INFO[b.ref as keyof typeof EARNED_INFO] : undefined;
  if (b.kind === 'earned' && !e) return null;
  const name = e?.name ?? b.name ?? 'Badge';
  return <span className="st-pin" title={name}><Medal emoji={e?.emoji ?? b.emoji ?? '🏅'} color={e?.color ?? b.color ?? '#f28c28'} seed={b.ref} size={size} label={name} /></span>;
}
