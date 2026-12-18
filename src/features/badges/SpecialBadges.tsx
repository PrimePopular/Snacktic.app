import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '../authentication';
import { Medal } from '../gallery';
import { Button, Card, TextField } from '../../shared/components';
import { abilityLabel, cancelBadgeTransfer, claimSpecialBadge, getMySpecialBadges, respondBadgeTransfer, transferSpecialBadge } from './badgeService';
import type { MySpecialBadges, SpecialBadge } from './badgeService';
import './badges.css';

const dateFormat = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short', year: 'numeric' });

/** Profile: the special badges a person holds, what each lets them do, passing one on, and badges others are passing to them. */
export function SpecialBadges() {
  const { profile } = useAuth();
  const [data, setData] = useState<MySpecialBadges | null>(null);
  const [passing, setPassing] = useState<string | null>(null);
  const [username, setUsername] = useState('');
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => { void getMySpecialBadges().then(setData); }, []);
  useEffect(() => { if (profile) load(); }, [profile, load]);

  async function run(action: () => Promise<void>, done: string) {
    setBusy(true);
    setMessage(null);
    try {
      await action();
      setMessage({ ok: true, text: done });
      setPassing(null);
      setUsername('');
      load();
    } catch (error) {
      setMessage({ ok: false, text: error instanceof Error ? error.message : 'Something went wrong. Try again.' });
    }
    setBusy(false);
  }

  if (!profile || !data) return null;
  const held = data.badges.filter((b) => b.status === 'active');
  const offered = data.badges.filter((b) => b.status === 'offered');
  if (held.length === 0 && data.incoming.length === 0 && offered.length === 0) return null;

  function locked(b: SpecialBadge): string | null {
    return b.lockedUntil && Date.parse(b.lockedUntil) > Date.now() ? dateFormat.format(new Date(b.lockedUntil)) : null;
  }

  return (
    <Card className="account-section special-badges">
      <h2>My special badges</h2>
      {data.incoming.map((t) => (
        <div key={t.id} className="special-badge special-badge--incoming">
          <Medal emoji={t.emoji} color={t.color} seed={t.slug} size={48} label={t.badge} />
          <div className="special-badge__body">
            <strong>{t.from} wants to pass you the {t.badge} badge</strong>
            <p className="text-secondary text-small">Badge number {t.serial}. It is yours only when you accept.</p>
            <div className="special-badge__actions">
              <Button disabled={busy} onClick={() => void run(() => respondBadgeTransfer(t.id, true), 'The badge is yours now.')}>Accept</Button>
              <Button variant="secondary" disabled={busy} onClick={() => void run(() => respondBadgeTransfer(t.id, false), 'You said no thanks.')}>No thanks</Button>
            </div>
          </div>
        </div>
      ))}
      {offered.map((b) => (
        <div key={b.id} className="special-badge special-badge--incoming">
          <Medal emoji={b.emoji} color={b.color} seed={b.slug} size={48} label={b.name} />
          <div className="special-badge__body">
            <strong>You were given the {b.name} badge</strong>
            <p className="text-secondary text-small">Claim it{b.expiresAt ? ` before ${dateFormat.format(new Date(b.expiresAt))}` : ' within 3 days'}, or it goes back.</p>
            <div className="special-badge__actions">
              <Button disabled={busy} onClick={() => void run(() => claimSpecialBadge(b.id), 'The badge is yours.')}>Claim badge</Button>
            </div>
          </div>
        </div>
      ))}
      {held.map((b) => (
        <div key={b.id} className="special-badge">
          <Medal emoji={b.emoji} color={b.color} seed={b.slug} size={48} label={b.name} />
          <div className="special-badge__body">
            <strong>{b.name} <span className="text-secondary">#{b.serial}{b.limited && b.maxSupply ? ` of ${b.maxSupply}` : ''}</span></strong>
            <p className="text-secondary text-small">{b.description}</p>
            {b.abilities.length > 0 && (
              <ul className="special-badge__abilities">
                {b.abilities.map((a) => <li key={a}>{abilityLabel(a)}</li>)}
              </ul>
            )}
            {b.pendingTo ? (
              <p className="text-small">Waiting for {b.pendingTo} to accept. <button type="button" className="link-button" onClick={() => void run(() => cancelBadgeTransfer(b.id), 'Cancelled.')}>Cancel</button></p>
            ) : b.transferable ? (
              passing === b.id ? (
                <form className="special-badge__form" onSubmit={(e) => { e.preventDefault(); void run(() => transferSpecialBadge(b.id, username), 'Offer sent. It moves when they accept.'); }}>
                  <TextField label="Their username" value={username} onChange={(e) => setUsername(e.target.value)} autoComplete="off" />
                  <p className="text-secondary text-small">If they accept, you lose what this badge lets you do, and it cannot move again for a while.</p>
                  <div className="special-badge__actions">
                    <Button type="submit" disabled={busy || !username.trim()}>Send offer</Button>
                    <Button variant="secondary" onClick={() => setPassing(null)}>Cancel</Button>
                  </div>
                </form>
              ) : locked(b) ? (
                <p className="text-secondary text-small">Can be passed on again after {locked(b)}.</p>
              ) : (
                <Button variant="secondary" onClick={() => { setPassing(b.id); setMessage(null); }}>Pass on</Button>
              )
            ) : null}
          </div>
        </div>
      ))}
      {message && <p className={message.ok ? 'form-notice' : 'form-error'} role={message.ok ? 'status' : 'alert'}>{message.text}</p>}
    </Card>
  );
}
