import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { useAuth } from '../../features/authentication';
import { validateUsername } from '../../features/authentication/validation';
import { TextField } from '../../shared/components';
import { bannerInfo, myBanners } from '../../features/banners';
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
      <div className="pf-preview" style={{ background: bannerCss(banner, me.username) }} aria-hidden="true">
        <span className="pf-preview__dot">{(nickname || me.username).charAt(0).toUpperCase()}</span>
        <strong>{nickname || me.username}</strong>
      </div>
      <TextField label="Nickname" value={nickname} onChange={(e) => setNickname(e.target.value)} autoCapitalize="none" maxLength={20} hint="This is the name people see. Your email is never shown." />
      <TextField label="About you" value={bio} onChange={(e) => setBio(e.target.value)} maxLength={140} hint={`${140 - bio.length} left`} />
      <fieldset className="pf-colors">
        <legend>Banner colour</legend>
        <div>
          {BANNERS.map((b) => (
            <button key={b.key} type="button" className="pf-swatch" style={{ background: bannerCss(b.key, '') }} aria-pressed={banner === b.key} aria-label={b.name} onClick={() => setBanner(b.key)} />
          ))}
        </div>
        {owned.length > 0 && (
          <div className="pf-owned">
            {owned.map((slug) => (
              <button key={slug} type="button" className="pf-btn" aria-pressed={banner === `anim:${slug}`} onClick={() => setBanner(`anim:${slug}`)}>{bannerInfo(slug).name}</button>
            ))}
          </div>
        )}
        <div className="pf-upload">
          <label className="pf-btn">
            {upBusy ? 'Uploading…' : isBannerPicture(banner) ? 'Change your picture' : 'Use your own picture'}
            <input type="file" accept="image/*" hidden disabled={upBusy} onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (!f) return; setUpBusy(true); setError(''); void uploadBanner(me.id, f).then((v) => { setBanner(v); setUpBusy(false); }, (err: unknown) => { setUpBusy(false); setError(err instanceof Error ? err.message : 'Could not upload.'); }); }} />
          </label>
          {isBannerPicture(banner) && <span className="text-secondary">Picture ready. Tap Save to keep it.</span>}
        </div>
      </fieldset>
      {error && <p className="form-error" role="alert">{error}</p>}
      <div className="pf-edit__buttons">
        <button type="submit" className="pf-btn pf-btn--main" disabled={busy}>{busy ? 'Saving…' : 'Save'}</button>
        <button type="button" className="pf-btn" onClick={onDone}>Cancel</button>
      </div>
    </form>
  );
}
