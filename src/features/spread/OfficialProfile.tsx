import { useEffect, useState } from 'react';
import { BANNERS, bannerCss } from '../../pages/profile/profileLook';
import { getSnackticProfile } from './spreadService';
import type { SnackticProfile } from './spreadService';
import { SnackticAvatar } from './PostCard';

/** The Snacktic account's page. It looks like a profile but it belongs to nobody: admins post to it. */
export function OfficialHeader({ onBack }: { onBack: () => void }) {
  const [info, setInfo] = useState<SnackticProfile | null>(null);
  useEffect(() => { void getSnackticProfile().then(setInfo); }, []);
  const banner = bannerCss(info?.banner ?? BANNERS[0].key, 'Snacktic');
  return (
    <header className="sp-prof">
      <button type="button" className="sp-prof__back" aria-label="Back to Spread" onClick={onBack}>
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.400" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M15 5l-7 7 7 7" /></svg>
      </button>
      <div className="sp-prof__banner" style={{ background: banner }} />
      <div className="sp-prof__who">
        <SnackticAvatar size={88} />
        <h2>Snacktic <span className="sp-prof__tag">Official</span></h2>
        <p>{info?.bio ?? ''}</p>
      </div>
    </header>
  );
}
