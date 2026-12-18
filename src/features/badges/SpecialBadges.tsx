import { useCallback, useEffect, useId, useState } from 'react';
import { useAuth } from '../authentication';
import { Medal } from '../gallery';
import { Button, Card, Modal, TextField } from '../../shared/components';
import {
  announceBadgesChanged, BADGES_CHANGED, cancelBadgeTransfer, claimSpecialBadge, getMySpecialBadges, perksOf, respondBadgeTransfer, transferSpecialBadge,
} from './badgeService';
import type { MySpecialBadges, SpecialBadge } from './badgeService';
import './badges.css';

const dateFormat = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short', year: 'numeric' });

/** Profile: the badges a person has earned as a tidy shelf. Tap one to see what it does; passing it on is tucked inside. */
export function SpecialBadges() {
  const { profile } = useAuth();
  const [data, setData] = useState<MySpecialBadges | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [passing, setPassing] = useState(false);
  const [howOpen, setHowOpen] = useState(false);
  const [username, setUsername] = useState('');
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const detailId = useId();
  const howId = useId();

  const load = useCallback(() => { void getMySpecialBadges().then(setData); }, []);
  useEffect(() => {
    if (!profile) return;
    load();
    window.addEventListener(BADGES_CHANGED, load);
    return () => window.removeEventListener(BADGES_CHANGED, load);
  }, [profile, load]);

  async function run(action: () => Promise<void>, done: string) {
    setBusy(true);
    setMessage(null);
    try {
      await action();
      setMessage({ ok: true, text: done });
      setPassing(false);
      setUsername('');
      load();
      announceBadgesChanged();
    } catch (error) {
      setMessage({ ok: false, text: error instanceof Error ? error.message : 'Something went wrong. Try again.' });
    }
    setBusy(false);
  }

  if (!profile || !data) return null;
  const held = data.badges.filter((b) => b.status === 'active');
  const offered = data.badges.filter((b) => b.status === 'offered');
  if (held.length === 0 && offered.length === 0 && data.incoming.length === 0) return null;
  const shown: SpecialBadge | undefined = data.badges.find((b) => b.id === open && b.status === 'active');
  const lockedUntil = shown?.lockedUntil && Date.parse(shown.lockedUntil) > Date.now() ? dateFormat.format(new Date(shown.lockedUntil)) : null;

  function close() { setOpen(null); setPassing(false); setUsername(''); setMessage(null); }

  return (
    <Card className="account-section special-badges">
      <h2>My badges</h2>

      {data.incoming.map((t) => (
        <div key={t.id} className="special-badge special-badge--incoming">
          <Medal emoji={t.emoji} color={t.color} seed={t.slug} size={44} label={t.badge} />
          <div className="special-badge__body">
            <strong>{t.from} wants to pass you the {t.badge} badge</strong>
            <p className="text-secondary text-small">It is yours only when you accept.</p>
            <div className="special-badge__actions">
              <Button disabled={busy} onClick={() => void run(() => respondBadgeTransfer(t.id, true), 'The badge is yours now.')}>Accept</Button>
              <Button variant="secondary" disabled={busy} onClick={() => void run(() => respondBadgeTransfer(t.id, false), 'You said no thanks.')}>No thanks</Button>
            </div>
          </div>
        </div>
      ))}

      {offered.map((b) => (
        <div key={b.id} className="special-badge special-badge--incoming">
          <Medal emoji={b.emoji} color={b.color} seed={b.slug} size={44} label={b.name} />
          <div className="special-badge__body">
            <strong>You were given the {b.name} badge</strong>
            <p className="text-secondary text-small">Claim it{b.expiresAt ? ` before ${dateFormat.format(new Date(b.expiresAt))}` : ' within 3 days'}, or it goes back.</p>
            <div className="special-badge__actions">
              <Button disabled={busy} onClick={() => void run(() => claimSpecialBadge(b.id), 'The badge is yours.')}>Claim badge</Button>
            </div>
          </div>
        </div>
      ))}

      {held.length > 0 && (
        <ul className="badge-shelf">
          {held.map((b) => (
            <li key={b.id}>
              <button type="button" className="badge-tile" onClick={() => { setOpen(b.id); setMessage(null); }} aria-label={`${b.name} badge, number ${b.serial}. View details`}>
                <Medal emoji={b.emoji} color={b.color} seed={b.slug} size={56} />
                <span className="badge-tile__name">{b.name}</span>
                <span className="badge-tile__no text-secondary">#{b.serial}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {message && !shown && <p className={message.ok ? 'form-notice' : 'form-error'} role={message.ok ? 'status' : 'alert'}>{message.text}</p>}
      <button type="button" className="link-button" onClick={() => setHowOpen(true)}>Earn more badges</button>

      <Modal open={shown !== undefined} onClose={close} labelledBy={detailId} className="badge-offer">
        {shown && (
          <div className="badge-offer__inner">
            <div className="badge-offer__medal"><Medal emoji={shown.emoji} color={shown.color} seed={shown.slug} size={104} label={shown.name} /></div>
            <h2 id={detailId}>{shown.name}</h2>
            <p className="badge-offer__serial">Badge number {shown.serial}{shown.limited && shown.maxSupply ? ` of ${shown.maxSupply}` : ''}</p>
            <p className="text-secondary">{shown.description}</p>
            <div className="badge-perks">
              <strong>What it does</strong>
              {perksOf(shown).length > 0
                ? <ul className="special-badge__abilities">{perksOf(shown).map((a) => <li key={a}>{a}</li>)}</ul>
                : <p className="text-secondary text-small">It is a mark of what you have done. Others may notice it.</p>}
            </div>
            {shown.pendingTo ? (
              <p className="text-small">Waiting for {shown.pendingTo} to accept. <button type="button" className="link-button" onClick={() => void run(() => cancelBadgeTransfer(shown.id), 'Cancelled.')}>Cancel</button></p>
            ) : shown.transferable ? (
              passing ? (
                <form className="special-badge__form" onSubmit={(e) => { e.preventDefault(); void run(() => transferSpecialBadge(shown.id, username), 'Offer sent. It moves when they accept.'); }}>
                  <TextField label="Their username" value={username} onChange={(e) => setUsername(e.target.value)} autoComplete="off" />
                  <p className="text-secondary text-small">If they accept, you lose what this badge does, and it cannot move again for a while.</p>
                  <div className="special-badge__actions">
                    <Button type="submit" disabled={busy || !username.trim()}>Send offer</Button>
                    <Button variant="secondary" onClick={() => setPassing(false)}>Back</Button>
                  </div>
                </form>
              ) : lockedUntil ? (
                <p className="text-secondary text-small">It can be passed on again after {lockedUntil}.</p>
              ) : (
                <button type="button" className="link-button" onClick={() => { setPassing(true); setMessage(null); }}>Pass this badge on</button>
              )
            ) : null}
            {message && <p className={message.ok ? 'form-notice' : 'form-error'} role={message.ok ? 'status' : 'alert'}>{message.text}</p>}
            <Button variant="secondary" onClick={close}>Close</Button>
          </div>
        )}
      </Modal>

      <Modal open={howOpen} onClose={() => setHowOpen(false)} labelledBy={howId} className="badge-offer">
        <div className="badge-offer__inner">
          <h2 id={howId}>Earn more badges</h2>
          <p className="text-secondary">Badges come from the Game gallery, and from other places around Snacktic too: finishing certain tasks, trying new things, or simply being active. Keep exploring and see what turns up.</p>
          <Button to="/gallery">Open the Game gallery</Button>
          <Button variant="secondary" onClick={() => setHowOpen(false)}>Close</Button>
        </div>
      </Modal>
    </Card>
  );
}
