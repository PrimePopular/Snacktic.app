import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '../authentication';
import { publicBadgesOf } from '../badges';
import type { PublicBadge } from '../badges';
import { Medal } from '../gallery';
import { Loading } from '../../shared/components';
import { toast } from '../../shared/toast';
import { getBalance, notifyPointsChanged, POINTS_CHANGED_EVENT } from '../points';
import { EARNED_INFO } from '../badges';
import { PinnedBadge, styleAttrs, useMyStyle } from '../../pages/profile/profileStyle';
import { useMyLook } from '../../pages/profile/profileLook';
import { FRAMES } from '../spread/richText';
import type { ProfileStyle } from '../../pages/profile/profileStyle';
import { SECTIONS, itemDef } from './catalog';
import type { StyleKind } from './catalog';
import { buyStyle, equipStyle, listStyleItems, restoreMyPhoto, setCustomColor, setMyPin, setMyStatus } from './styleService';
import type { ShopItem } from './styleService';
import './styleshop.css';

const KEY: Partial<Record<StyleKind, keyof ProfileStyle>> = { theme: 'theme', background: 'bg', frame: 'frame', decoration: 'deco', layout: 'layout', effect: 'fx', badge: 'pin', poststyle: 'post' };
const avatarFile = (slug: string) => `/avatars/${slug.slice(7)}.svg`;
const BIG = 3000;

/** A small profile card that shows one look. `look` is what to put on it. */
function Mini({ look, name, hero, badges }: { look: ProfileStyle; name: string; hero?: boolean; badges: PublicBadge[] }) {
  return (
    <div className={`pf-head st-mini${hero ? ' st-mini--hero' : ''}`} {...styleAttrs(look)}>
      <div className="st-mini__banner" />
      <div className="pf-who">
        <div className="pf-photo"><span className="pf-avatar"><span aria-hidden="true">{name.charAt(0).toUpperCase()}</span></span></div>
        <strong className="pf-name">{name}<PinnedBadge pin={look.pin} badges={badges} size={hero ? 24 : 18} /></strong>
        {look.status && <span className="pf-status">{look.status}</span>}
      </div>
    </div>
  );
}

/** The Style tab in Rewards: your look on top, then everything you can buy, one section at a time. */
export function StyleShop() {
  const { profile } = useAuth();
  const mine = useMyStyle(profile?.id);
  const look = useMyLook(profile?.id);
  const [items, setItems] = useState<ShopItem[] | null>(null);
  const [kind, setKind] = useState<StyleKind>('theme');
  const [balance, setBalance] = useState(0);
  const [busy, setBusy] = useState<string | null>(null);
  const [badges, setBadges] = useState<PublicBadge[]>([]);
  const [status, setStatus] = useState<string | null>(null);
  const [colour, setColour] = useState('#ff9f43');

  const load = useCallback(async () => { setItems(await listStyleItems()); }, []);
  useEffect(() => { void load(); }, [load]);
  useEffect(() => { if (profile) void publicBadgesOf(profile.id).then(setBadges).catch(() => undefined); }, [profile]);
  useEffect(() => {
    const read = () => { void getBalance().then(setBalance).catch(() => undefined); };
    read();
    window.addEventListener(POINTS_CHANGED_EVENT, read);
    return () => window.removeEventListener(POINTS_CHANGED_EVENT, read);
  }, []);
  useEffect(() => { if (mine.color) setColour(mine.color); }, [mine.color]);
  if (!profile) return null;
  if (items === null) return <Loading />;

  const name = profile.username;
  const section = SECTIONS.find((s) => s.kind === kind) ?? SECTIONS[0];
  const list = items.filter((i) => i.kind === kind);
  const isOn = (i: ShopItem): boolean => {
    if (i.kind === 'badge') return mine.pin === `shop:${i.slug}`;
    if (i.kind === 'avatar') return !!look.avatarUrl && look.avatarUrl.endsWith(avatarFile(i.slug));
    const k = KEY[i.kind as StyleKind];
    return k ? mine[k] === i.slug : false;
  };

  async function run(slug: string, job: () => Promise<void>, done: string) {
    setBusy(slug);
    try { await job(); toast(done, 'ok'); } catch (e) { toast(e instanceof Error ? e.message : 'Something went wrong.', 'bad'); }
    setBusy(null);
  }
  const buy = (i: ShopItem) => {
    if (i.price >= BIG && !window.confirm(`Spend ${i.price.toLocaleString()} points on ${itemDef(i.slug).name}?`)) return;
    void run(i.slug, async () => { await buyStyle(i.slug); notifyPointsChanged(); await load(); }, `${itemDef(i.slug).name} is yours. Tap Use to put it on.`);
  };
  const toggle = (i: ShopItem) => void run(i.slug, () => equipStyle(i.kind, isOn(i) ? null : i.slug), isOn(i) ? 'Taken off' : 'On your profile');
  const earnedPins = badges.filter((b) => b.kind !== 'earned' || EARNED_INFO[b.ref as keyof typeof EARNED_INFO]);
  const ownedBadges = items.filter((i) => i.kind === 'badge' && i.owned);

  async function reset() {
    if (!window.confirm('Take everything off your profile? You keep what you bought.')) return;
    setBusy('reset');
    try { for (const s of SECTIONS) if (s.kind !== 'badge') await equipStyle(s.kind, null); await setMyPin(null); toast('Back to the normal look', 'ok'); } catch (e) { toast(e instanceof Error ? e.message : 'Could not reset.', 'bad'); }
    setBusy(null);
  }
  const statusValue = status ?? mine.status ?? '';
  const wearingAvatar = !!look.avatarUrl && look.avatarUrl.startsWith('/avatars/');

  return (
    <section className="ss" aria-label="Style shop">
      <div className="ss-mine">
        <h2>Your look</h2>
        <Mini look={mine} name={name} hero badges={badges} />
        <label className="field"><span className="field__label">Status</span>
          <input className="field__input" value={statusValue} maxLength={60} placeholder="A short line under your name" onChange={(e) => setStatus(e.target.value)} />
        </label>
        <div className="ss-card__row">
          <button type="button" className="ss-btn" disabled={busy === 'status' || status === null} onClick={() => void run('status', async () => { await setMyStatus(statusValue); setStatus(null); }, 'Status saved')}>Save status</button>
          <button type="button" className="ss-btn" disabled={busy === 'reset'} onClick={() => void reset()}>Take everything off</button>
          {wearingAvatar && <button type="button" className="ss-btn" disabled={busy === 'photo'} onClick={() => { setBusy('photo'); void restoreMyPhoto(profile.id).then((p) => toast(p ?? 'Back to your photo', p ? 'bad' : 'ok')).finally(() => setBusy(null)); }}>Back to my photo</button>}
        </div>
        {(earnedPins.length > 0 || ownedBadges.length > 0) && (
          <div>
            <strong>Badge next to your name</strong>
            <div className="ss-chips" role="group" aria-label="Pick a badge to show next to your name">
              <button type="button" aria-pressed={!mine.pin} onClick={() => void run('pin', () => setMyPin(null), 'Badge taken off')}>None</button>
              {earnedPins.map((b) => {
                const e = b.kind === 'earned' ? EARNED_INFO[b.ref as keyof typeof EARNED_INFO] : undefined;
                const key = `${b.kind}:${b.ref}`;
                return <button key={key} type="button" aria-pressed={mine.pin === key} aria-label={e?.name ?? b.name ?? 'Badge'} onClick={() => void run('pin', () => setMyPin(key), 'Badge on')}><Medal emoji={e?.emoji ?? b.emoji ?? '🏅'} color={e?.color ?? b.color ?? '#f28c28'} seed={b.ref} size={30} label={e?.name ?? b.name ?? 'Badge'} /></button>;
              })}
              {ownedBadges.map((i) => <button key={i.slug} type="button" aria-pressed={mine.pin === `shop:${i.slug}`} aria-label={itemDef(i.slug).name} onClick={() => toggle(i)}><Medal emoji={itemDef(i.slug).emoji ?? '🏅'} color={itemDef(i.slug).color ?? '#f28c28'} seed={i.slug} size={30} label={itemDef(i.slug).name} /></button>)}
            </div>
          </div>
        )}
      </div>

      <div className="ss-chips" role="tablist" aria-label="Style sections">
        {SECTIONS.map((s) => <button key={s.kind} type="button" role="tab" aria-selected={kind === s.kind} aria-pressed={kind === s.kind} onClick={() => setKind(s.kind)}>{s.label}</button>)}
      </div>
      <p className="text-secondary">{section.hint} You have <strong>{balance.toLocaleString()}</strong> points.</p>

      {list.length === 0 ? <p className="text-secondary">Nothing here right now. Check back soon.</p> : (
        <div className="ss-grid">
          {list.map((i) => {
            const d = itemDef(i.slug);
            const on = isOn(i);
            const key = KEY[i.kind as StyleKind];
            const preview: ProfileStyle = i.kind === 'badge' || !key ? {} : { [key]: i.slug, color: i.slug === 'theme-custom' ? colour : undefined };
            const frame = i.kind === 'postframe' ? FRAMES.find((f) => f.shop === i.slug) : undefined;
            return (
              <article key={i.slug} className={`ss-card${on ? ' is-on' : ''}`}>
                {i.kind === 'avatar' ? <div className="ss-badge"><img className="ss-av" src={avatarFile(i.slug)} alt="" loading="lazy" /></div>
                  : i.kind === 'poststyle' ? <div className="ss-badge"><div className="sp-post ss-samplepost" data-pst={i.slug.slice(7)}><b>{name}</b><span>Anyone know a good place for jollof near campus?</span></div></div>
                  : frame ? <div className="ss-sampleframe" style={{ background: frame.bg, color: frame.fg }}>Your words here</div>
                  : i.kind === 'badge'
                  ? <div className="ss-badge"><Medal emoji={d.emoji ?? '🏅'} color={d.color ?? '#f28c28'} seed={i.slug} size={64} label={d.name} /></div>
                  : i.kind === 'theme' && i.slug !== 'theme-custom' ? <div className="ss-swatch" style={{ background: d.hex }} aria-hidden="true" />
                  : <Mini look={preview} name={name} badges={[]} />}
                <div className="ss-card__row"><strong>{d.name}</strong><span className={`ss-rare ss-rare--${i.rarity}`}>{i.rarity}</span></div>
                {d.note && <small>{d.note}</small>}
                {i.left !== null && !i.owned && <small>{i.left} left</small>}
                {i.slug === 'theme-custom' && i.owned && (
                  <div className="ss-colour">
                    <input type="color" value={colour} aria-label="Pick your colour" onChange={(e) => setColour(e.target.value)} />
                    <button type="button" className="ss-btn" disabled={busy === i.slug} onClick={() => void run(i.slug, async () => { await setCustomColor(colour); await equipStyle('theme', 'theme-custom'); }, 'Colour saved')}>Use this colour</button>
                  </div>
                )}
                {i.owned
                  ? (i.slug === 'theme-custom' ? null : i.kind === 'postframe' ? <small>Yours. Pick it when you write a post.</small> : <button type="button" className="ss-btn" disabled={busy === i.slug} aria-pressed={on} onClick={() => toggle(i)}>{on ? 'In use. Tap to take off' : 'Use'}</button>)
                  : <button type="button" className="ss-btn ss-btn--buy" disabled={busy === i.slug || balance < i.price || !i.forSale} onClick={() => buy(i)}>{balance < i.price ? `${i.price.toLocaleString()} points` : `Buy for ${i.price.toLocaleString()} points`}</button>}
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
