import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { useAuth } from '../../features/authentication';
import { validateUsername } from '../../features/authentication/validation';
import { TextField } from '../../shared/components';
import { BannerArt, animSlug, bannerInfo, isAnimBanner, myBanners } from '../../features/banners';
import { BANNERS, bannerCss, defaultBanner, isBannerPicture, saveLook, uploadBanner } from './profileLook';
import type { MyLook } from './profileLook';

/** Change the three things people see first: your nickname, your line, your banner colour. The picture changes from the camera button. */
export function EditProfile({ look, onDone }: { look: MyLook; onDone: () => void }) {
  const auth = useAuth();
  const profile = auth.profile;
  const [nickname, setNickname] = useState(profile?.username ?? '');
  const [bio, setBio] = useState(look.bio);
  const [upBusy, setUpBusy] = useState(false);
  const [banner, setBanner] = useState(look.banner ?? defaultBanner(profile?.username ?? ''));
  const [error, setError] = useState('');
  const [owned, setOwned] = useState<string[]>([]);
  useEffect(() => { void myBanners().then(setOwned); }, []);
  const [busy, setBusy] = useState(false);
  if (!profile) return null;
  const me = profile;

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError('');
    const bad = validateUsername(nickname);
    if (bad) { setError(bad); return; }
    setBusy(true);
    if (nickname.trim() !== me.username) {
      const r = await auth.updateDetails({ username: nickname.trim() });
      if (!r.ok) { setBusy(false); setError(r.message); return; }
    }
    const problem = await saveLook(me.id, { bio: bio.trim(), banner });
    setBusy(false);
    if (problem) { setError(problem); return; }
    onDone();
  }

  return (
    <form className="pf-edit" onSubmit={(e) => void submit(e)} noValidate>
      <div className="pf-prev" style={isAnimBanner(banner) ? undefined : { background: bannerCss(banner, me.username) }}>
        {isAnimBanner(banner) && <BannerArt slug={animSlug(banner)} play={false} />}
        <span className="pf-prev__who"><span className="pf-preview__dot">{(nickname || me.username).charAt(0).toUpperCase()}</span><strong>{nickname || me.username}</strong></span>
      </div>
      <TextField label="Nickname" value={nickname} onChange={(e) => setNickname(e.target.value)} autoCapitalize="none" maxLength={20} hint="This is the name people see. Your email is never shown." />
      <TextField label="About you" value={bio} onChange={(e) => setBio(e.target.value)} maxLength={140} hint={`${140 - bio.length} left`} />
      <fieldset className="pf-colors">
        <legend>Banner</legend>
        <div className="pf-tiles">
          {BANNERS.map((b) => (
            <button key={b.key} type="button" className="pf-tile" aria-pressed={banner === b.key} aria-label={b.name} onClick={() => setBanner(b.key)}>
              <span className="pf-tile__pic" style={{ background: bannerCss(b.key, '') }} />
              <span className="pf-tile__name">{b.name}</span>
            </button>
          ))}
          {owned.map((slug) => (
            <button key={slug} type="button" className="pf-tile" aria-pressed={banner === `anim:${slug}`} onClick={() => setBanner(`anim:${slug}`)}>
              <span className="pf-tile__pic"><img src={`/banners/${slug}.jpg`} alt="" loading="lazy" /></span>
              <span className="pf-tile__name">{bannerInfo(slug).name}</span>
            </button>
          ))}
          {isBannerPicture(banner) && (
            <button type="button" className="pf-tile" aria-pressed="true" aria-label="Your picture">
              <span className="pf-tile__pic" style={{ background: bannerCss(banner, '') }} />
              <span className="pf-tile__name">Your picture</span>
            </button>
          )}
          <label className="pf-tile pf-tile--add">
            <span className="pf-tile__pic">{upBusy ? '…' : '+'}</span>
            <span className="pf-tile__name">{isBannerPicture(banner) ? 'Change picture' : 'Add a picture'}</span>
            <input type="file" accept="image/*" hidden disabled={upBusy} onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (!f) return; setUpBusy(true); setError(''); void uploadBanner(me.id, f).then((v) => { setBanner(v); setUpBusy(false); }, (err: unknown) => { setUpBusy(false); setError(err instanceof Error ? err.message : 'Could not upload.'); }); }} />
          </label>
        </div>
        {owned.length === 0 && <p className="text-secondary text-small">Moving banners are sold in Rewards, under Digital.</p>}
      </fieldset>
      {error && <p className="form-error" role="alert">{error}</p>}
      <div className="pf-edit__buttons">
        <button type="submit" className="pf-btn pf-btn--main" disabled={busy}>{busy ? 'Saving…' : 'Save'}</button>
        <button type="button" className="pf-btn" onClick={onDone}>Cancel</button>
      </div>
    </form>
  );
}
