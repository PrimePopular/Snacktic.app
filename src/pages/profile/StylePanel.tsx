import { useEffect, useState } from 'react';
import { useAuth } from '../../features/authentication';
import { EARNED_INFO, publicBadgesOf } from '../../features/badges';
import type { PublicBadge } from '../../features/badges';
import { TextField } from '../../shared/components';
import { ACCENTS, CARDS, FONTS, INTROS, PinnedBadge, saveStyle, styleClasses, styleVars } from './profileStyle';
import type { ProfileStyle } from './profileStyle';
import { BannerStrip } from '../../features/banners';
import { Medal } from '../../features/gallery';
import type { MyLook } from './profileLook';

function Seg({ label, value, items, onPick }: { label: string; value: string; items: readonly (readonly [string, string])[]; onPick: (v: string) => void }) {
  return (
    <fieldset className="st-group">
      <legend>{label}</legend>
      <div className="st-seg">
        {items.map(([k, n]) => <button key={k} type="button" aria-pressed={value === k} onClick={() => onPick(k)}>{n}</button>)}
      </div>
    </fieldset>
  );
}

/** Style your page: a live preview on top, then the choices. Nothing changes for anyone until you press Save. */
export function StylePanel({ look, current, onDone }: { look: MyLook; current: ProfileStyle; onDone: () => void }) {
  const { profile } = useAuth();
  const [s, setS] = useState<ProfileStyle>(current);
  const [badges, setBadges] = useState<PublicBadge[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => { if (profile) void publicBadgesOf(profile.id).then(setBadges).catch(() => undefined); }, [profile]);
  if (!profile) return null;
  const set = (patch: Partial<ProfileStyle>) => setS((o) => ({ ...o, ...patch }));
  const align = s.align ?? 'center';

  async function save() {
    setBusy(true); setError('');
    const problem = await saveStyle(s);
    setBusy(false);
    if (problem) setError(problem); else onDone();
  }

  return (
    <div className="st">
      <div className={`${styleClasses(s, 'pf-head')} st-prev`} style={styleVars(s)}>
        <BannerStrip className="pf-banner st-prev__banner" banner={look.banner} name={profile.username} />
        <div className={`pf-who${align === 'left' ? ' pf-who--left' : ''}`}>
          <div className="pf-photo"><span className="pf-avatar st-prev__avatar">{look.avatarUrl ? <img src={look.avatarUrl} alt="" /> : <span aria-hidden="true">{profile.username.charAt(0).toUpperCase()}</span>}</span></div>
          <h2 className="pf-name">{profile.username}<PinnedBadge pin={s.pin} badges={badges} size={28} /></h2>
          {s.status && <p className="pf-status">{s.status}</p>}
        </div>
      </div>

      <fieldset className="st-group">
        <legend>Accent colour</legend>
        <div className="st-swatches">
          {ACCENTS.map((a) => <button key={a.key} type="button" aria-label={a.name} aria-pressed={(s.accent ?? 'orange') === a.key} style={{ background: a.hex }} onClick={() => set({ accent: a.key })} />)}
        </div>
      </fieldset>

      <fieldset className="st-group">
        <legend>Name font</legend>
        <div className="st-fonts">
          {FONTS.map((f) => <button key={f.key} type="button" aria-pressed={(s.font ?? 'normal') === f.key} style={{ fontFamily: f.css }} onClick={() => set({ font: f.key })}>{f.name}</button>)}
        </div>
      </fieldset>

      <Seg label="Layout" value={align} items={[['center', 'Centred'], ['left', 'Left']]} onPick={(v) => set({ align: v })} />
      <Seg label="Card look" value={s.card ?? 'bold'} items={CARDS} onPick={(v) => set({ card: v })} />
      <Seg label="When your page opens" value={s.intro ?? 'none'} items={INTROS} onPick={(v) => set({ intro: v })} />

      <TextField label="Status" value={s.status ?? ''} maxLength={60} onChange={(e) => set({ status: e.target.value })} hint={`A short line under your name. ${60 - (s.status ?? '').length} left`} />

      <fieldset className="st-group">
        <legend>Badge next to your name</legend>
        {badges.length === 0 ? <p className="text-secondary text-small">Badges you collect will show up here to pick from.</p> : (
          <div className="st-badges">
            <button type="button" className="st-badge st-badge--none" aria-pressed={!s.pin} onClick={() => set({ pin: undefined })}>None</button>
            {badges.map((b) => {
              const e = b.kind === 'earned' ? EARNED_INFO[b.ref as keyof typeof EARNED_INFO] : undefined;
              if (b.kind === 'earned' && !e) return null;
              const key = `${b.kind}:${b.ref}`;
              const name = e?.name ?? b.name ?? 'Badge';
              return (
                <button key={key} type="button" className="st-badge" aria-pressed={s.pin === key} aria-label={name} onClick={() => set({ pin: key })}>
                  <Medal emoji={e?.emoji ?? b.emoji ?? '🏅'} color={e?.color ?? b.color ?? '#f28c28'} seed={b.ref} size={40} label={name} />
                </button>
              );
            })}
          </div>
        )}
      </fieldset>

      {error && <p className="form-error" role="alert">{error}</p>}
      <div className="pf-edit__buttons">
        <button type="button" className="pf-btn pf-btn--main" disabled={busy} onClick={() => void save()}>{busy ? 'Saving…' : 'Save'}</button>
        <button type="button" className="pf-btn" onClick={() => setS({})}>Reset</button>
        <button type="button" className="pf-btn" onClick={onDone}>Cancel</button>
      </div>
    </div>
  );
}
