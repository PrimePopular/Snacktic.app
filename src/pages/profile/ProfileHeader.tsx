import { useEffect, useRef, useState } from 'react';
import type { ChangeEvent } from 'react';
import { Link } from '../../core/router';
import { isAdminRole, roleLabel, useAuth } from '../../features/authentication';
import { getMySpecialBadges } from '../../features/badges/badgeService';
import { listMyBadges } from '../../features/gallery';
import { getBalance, POINTS_CHANGED_EVENT } from '../../features/points';
import { getMyInvite } from '../../features/invites/inviteService';
import { useCountUp } from '../../shared/useCountUp';
import { BannerStrip } from '../../features/banners';
import { uploadAvatar } from './profileLook';
import { ImageFit, PhotoViewer } from '../../shared/ImageFit';
import type { MyLook } from './profileLook';
import { PinnedBadge, styleClasses, styleVars } from './profileStyle';
import type { ProfileStyle } from './profileStyle';
import { publicBadgesOf } from '../../features/badges';
import type { PublicBadge } from '../../features/badges';

/**
 * The top of the profile. One big picture, your name under it, a line about you, three small numbers and two buttons.
 * Everything about you sits around the picture; the page below is only what you do with it.
 */
export function ProfileHeader({ look, style, onEdit, onSend, onStyle, sendOpen, styleOpen }: { look: MyLook; style: ProfileStyle; onEdit: () => void; onSend: () => void; onStyle: () => void; sendOpen: boolean; styleOpen: boolean }) {
  const { profile } = useAuth();
  const [balance, setBalance] = useState<number | null>(null);
  const [badgeCount, setBadgeCount] = useState<number | null>(null);
  const [joined, setJoined] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [fitting, setFitting] = useState<File | null>(null);
  const [viewing, setViewing] = useState(false);
  const [error, setError] = useState('');
  const [badges, setBadges] = useState<PublicBadge[]>([]);
  const counted = useCountUp(balance);
  const file = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let active = true;
    const load = () => { getBalance().then((v) => active && setBalance(v)).catch(() => undefined); };
    load();
    window.addEventListener(POINTS_CHANGED_EVENT, load);
    void Promise.all([getMySpecialBadges(), listMyBadges()]).then(([s, g]) => active && setBadgeCount(s.badges.length + g.length)).catch(() => undefined);
    void getMyInvite().then((i) => active && i.enabled && setJoined(i.joined)).catch(() => undefined);
    return () => { active = false; window.removeEventListener(POINTS_CHANGED_EVENT, load); };
  }, []);

  useEffect(() => { if (profile) void publicBadgesOf(profile.id).then(setBadges).catch(() => undefined); }, [profile]);

  if (!profile) return null;

  function pick(e: ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (f) setFitting(f);
  }
  async function save(f: File) {
    setFitting(null);
    if (!profile) return;
    setBusy(true);
    setError('');
    const problem = await uploadAvatar(profile.id, f);
    setBusy(false);
    if (problem) setError(problem);
  }

  const initial = profile.username.charAt(0).toUpperCase();
  return (
    <header className={styleClasses(style, 'pf-head')} style={styleVars(style)}>
      <BannerStrip className="pf-banner" banner={look.banner} name={profile.username} />
      <div className={`pf-who${style.align === 'left' ? ' pf-who--left' : ''}`}>
        <div className="pf-photo">
          <button type="button" className={`pf-avatar${busy ? ' pf-avatar--busy' : ''}`} aria-label="View profile picture" disabled={!look.avatarUrl} onClick={() => setViewing(true)}>
            {look.avatarUrl ? <img src={look.avatarUrl} alt="" /> : <span aria-hidden="true">{initial}</span>}
          </button>
          <button type="button" className="pf-cam" onClick={() => file.current?.click()} aria-label="Change profile picture" disabled={busy}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 8h3l2-3h6l2 3h3v11H4Z" /><circle cx="12" cy="13" r="3.5" /></svg>
          </button>
          <input ref={file} type="file" accept="image/*" hidden onChange={pick} />
        </div>
        <h1 className="pf-name">{profile.username}<PinnedBadge pin={style.pin} badges={badges} size={30} /></h1>
        {isAdminRole(profile.role) && <span className="pf-tag">{roleLabel(profile.role)}</span>}
        {style.status && <p className="pf-status">{style.status}</p>}
        <p className={look.bio ? 'pf-bio' : 'pf-bio pf-bio--empty'}>
          {look.bio || <button type="button" className="link-button" onClick={onEdit}>Add a short line about you</button>}
        </p>
        {error && <p className="form-error" role="alert">{error}</p>}
        {fitting && <ImageFit file={fitting} aspect={1} shape="circle" title="Fit your profile picture" outWidth={400} onDone={(f) => void save(f)} onCancel={() => setFitting(null)} />}
        {viewing && look.avatarUrl && <PhotoViewer src={look.avatarUrl} name={profile.username} onClose={() => setViewing(false)} />}

        <ul className="pf-stats" aria-label="Your numbers">
          <li><Link to="/rewards" className="pf-stat"><strong>{balance === null ? '–' : counted.value.toLocaleString()}</strong><small>points</small></Link></li>
          <li><span className="pf-stat"><strong>{badgeCount ?? '–'}</strong><small>badges</small></span></li>
          {joined !== null && <li><span className="pf-stat"><strong>{joined}</strong><small>friends joined</small></span></li>}
        </ul>

        <div className="pf-actions">
          <button type="button" className="pf-btn pf-btn--main" onClick={onEdit}>Edit profile</button>
          <button type="button" className="pf-btn" aria-expanded={styleOpen} onClick={onStyle}>Style</button>
          <button type="button" className="pf-btn" aria-expanded={sendOpen} onClick={onSend}>Send points</button>
        </div>
      </div>
    </header>
  );
}
