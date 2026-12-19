import { useEffect, useId, useState } from 'react';
import { useAuth } from '../authentication';
import { Medal } from '../gallery';
import { Button, Modal } from '../../shared/components';
import { announceBadgesChanged, BADGES_CHANGED, claimSpecialBadge, getMySpecialBadges, perksOf } from './badgeService';
import type { SpecialBadge } from './badgeService';
import './badges.css';

/** A badge the owner has given you pops up on screen, and it becomes yours when you tap Claim. */
export function BadgeOffer() {
  const { profile } = useAuth();
  const [offer, setOffer] = useState<SpecialBadge | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const titleId = useId();
  const userId = profile?.id;

  useEffect(() => {
    if (!userId) return;
    let alive = true;
    const load = () => { void getMySpecialBadges().then((d) => { if (alive) setOffer((cur) => cur ?? d.badges.find((b) => b.status === 'offered') ?? null); }); };
    load();
    window.addEventListener(BADGES_CHANGED, load);
    return () => { alive = false; window.removeEventListener(BADGES_CHANGED, load); };
  }, [userId]);

  async function claim() {
    if (!offer) return;
    setBusy(true);
    setError('');
    try {
      await claimSpecialBadge(offer.id);
      setOffer(null);
      announceBadgesChanged();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not claim it. Try again.');
    }
    setBusy(false);
  }

  return (
    <Modal open={offer !== null} onClose={() => setOffer(null)} labelledBy={titleId} className="badge-offer">
      {offer && (
        <div className="badge-offer__inner">
          <div className="badge-offer__medal"><Medal emoji={offer.emoji} color={offer.color} seed={offer.slug} size={120} label={offer.name} /></div>
          <h2 id={titleId}>You were given the {offer.name} badge</h2>
          <p className="text-secondary">{offer.description}</p>
          <p className="badge-offer__serial">Badge number {offer.serial}{offer.limited && offer.maxSupply ? ` of ${offer.maxSupply}` : ''}</p>
          {perksOf(offer).length > 0 && (
            <ul className="special-badge__abilities">{perksOf(offer).map((a) => <li key={a}>{a}</li>)}</ul>
          )}
          {error && <p className="form-error" role="alert">{error}</p>}
          <p className="text-secondary text-small">Claim it within 3 days, or it goes back.</p>
          <Button onClick={() => void claim()} disabled={busy}>Claim badge</Button>
          <Button variant="secondary" onClick={() => setOffer(null)}>Later</Button>
        </div>
      )}
    </Modal>
  );
}
