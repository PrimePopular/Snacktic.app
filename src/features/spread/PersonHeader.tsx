import { useEffect, useState } from 'react';
import { BannerStrip } from '../banners';
import { BANNERS, bannerCss } from '../../pages/profile/profileLook';
import { getPublicProfile, getSnackticProfile, ownerSetSnackticProfile } from './spreadService';
import type { PublicProfile, SnackticProfile } from './spreadService';
import { SnackticAvatar } from './PostCard';
import { PhotoViewer } from '../../shared/ImageFit';
import { EARNED_INFO, publicBadgesOf } from '../badges';
import type { PublicBadge } from '../badges';
import { Medal } from '../gallery';
import '../gallery/medal.css';
import { PinnedBadge, parseStyle, styleClasses, styleVars } from '../../pages/profile/profileStyle';

function Back({ onBack }: { onBack: () => void }) {
  return (
    <button type="button" className="sp-prof__back" aria-label="Back" onClick={onBack}>
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.400" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M15 5l-7 7 7 7" /></svg>
    </button>
  );
}

/** Another person's page header: banner, picture, nickname, bio. Never an email. */
export function PersonHeader({ userId, onBack }: { userId: string; onBack: () => void }) {
  const [info, setInfo] = useState<PublicProfile | null | undefined>(undefined);
  useEffect(() => { void getPublicProfile(userId).then(setInfo).catch(() => setInfo(null)); }, [userId]);
  const [badges, setBadges] = useState<PublicBadge[]>([]);
  useEffect(() => { void publicBadgesOf(userId).then(setBadges); }, [userId]);
  const name = info?.username ?? 'Student';
  const [viewing, setViewing] = useState(false);
  const st = parseStyle(info?.style);
  return (
    <header className={styleClasses(st, 'sp-prof')} style={styleVars(st)}>
      <Back onBack={onBack} />
      <BannerStrip className="sp-prof__banner" banner={info?.banner} name={name} />
      <div className={`sp-prof__who${st.align === 'center' ? ' sp-prof__who--center' : ''}`}>
        <button type="button" className="sp-avatar sp-avatar--xl sp-avatar--btn" aria-label={`View ${name}'s picture`} disabled={!info?.avatarUrl} onClick={() => setViewing(true)}>{info?.avatarUrl ? <img src={info.avatarUrl} alt="" /> : name.charAt(0).toUpperCase()}</button>
        {viewing && info?.avatarUrl && <PhotoViewer src={info.avatarUrl} name={name} onClose={() => setViewing(false)} />}
        <h2 className="pf-name">{name}<PinnedBadge pin={st.pin} badges={badges} size={26} /></h2>
        {st.status && <p className="pf-status">{st.status}</p>}
        {badges.length > 0 && (
          <ul className="sp-prof__badges" aria-label="Badges">
            {badges.map((b) => {
              const e = b.kind === 'earned' ? EARNED_INFO[b.ref as keyof typeof EARNED_INFO] : undefined;
              if (b.kind === 'earned' && !e) return null;
              const name = e?.name ?? b.name ?? 'Badge';
              return <li key={`${b.kind}:${b.ref}`} title={name}><Medal emoji={e?.emoji ?? b.emoji ?? '🏅'} color={e?.color ?? b.color ?? '#f28c28'} seed={b.ref} size={40} label={name} /></li>;
            })}
          </ul>
        )}
        {info?.bio && <p>{info.bio}</p>}
        {info && <p className="sp-prof__counts"><strong>{info.posts}</strong> posts · <strong>{info.reposts}</strong> reposts</p>}
      </div>
    </header>
  );
}

/** Snacktic's page. The owner sees an Edit button for the bio and banner. */
export function OfficialHeader({ onBack, isOwner }: { onBack: () => void; isOwner: boolean }) {
  const [info, setInfo] = useState<SnackticProfile | null>(null);
  const [editing, setEditing] = useState(false);
  const [bio, setBio] = useState('');
  const [banner, setBanner] = useState(BANNERS[0].key);
  const [msg, setMsg] = useState('');
  useEffect(() => { void getSnackticProfile().then((i) => { setInfo(i); setBio(i.bio); setBanner(i.banner); }); }, []);
  async function save() {
    setMsg('');
    try { await ownerSetSnackticProfile(bio, banner); setInfo({ ...(info as SnackticProfile), bio, banner }); setEditing(false); } catch (e) { setMsg(e instanceof Error ? e.message : 'Could not save.'); }
  }
  return (
    <header className="sp-prof">
      <Back onBack={onBack} />
      <div className="sp-prof__banner" style={{ background: bannerCss(editing ? banner : info?.banner ?? BANNERS[0].key, 'Snacktic') }} />
      <div className="sp-prof__who">
        <SnackticAvatar size={88} />
        <h2>Snacktic <span className="sp-prof__tag">Official</span></h2>
        <p>{editing ? '' : info?.bio ?? ''}</p>
        {isOwner && !editing && <button type="button" className="sp-btn sp-prof__edit" onClick={() => setEditing(true)}>Edit profile</button>}
        {editing && (
          <div className="sp-prof__form">
            <label htmlFor="snx-bio">Bio</label>
            <textarea id="snx-bio" value={bio} maxLength={200} rows={3} onChange={(e) => setBio(e.target.value)} />
            <div className="sp-swatches" role="group" aria-label="Banner colour">
              {BANNERS.map((b) => <button key={b.key} type="button" aria-label={b.name} aria-pressed={banner === b.key} style={{ background: b.css }} onClick={() => setBanner(b.key)} />)}
            </div>
            {msg && <p className="form-error" role="alert">{msg}</p>}
            <div className="sp-edit__row">
              <button type="button" className="sp-btn sp-btn--main" onClick={() => void save()}>Save</button>
              <button type="button" className="sp-btn" onClick={() => { setEditing(false); setBio(info?.bio ?? ''); setBanner(info?.banner ?? BANNERS[0].key); }}>Cancel</button>
            </div>
          </div>
        )}
      </div>
    </header>
  );
}
