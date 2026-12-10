import { useEffect, useState } from 'react';
import { getBonusStatus, isDiscountLive, isOfferLive, NO_BONUS, priceOf } from '../../features/bonus';
import { CardArt } from '../../features/feed';
import { listRewards } from '../../features/points';
import type { Reward } from '../../features/points';
import { Link, navigate } from '../../core/router';
import { pictureUrl } from '../../services/pictures';

const WEEK = 7 * 86_400_000;

function badge(r: Reward): string | null {
  if (r.stock !== null && r.stock > 0 && r.stock <= 5) return 'Limited';
  if ((r.isBonus && isOfferLive(r)) || isDiscountLive(r)) return 'Offer';
  if (r.createdAt && Date.now() - Date.parse(r.createdAt) < WEEK) return 'New';
  return null;
}

/** A swipeable row of featured rewards for the Home feed. Tapping one opens it in the Rewards Store; "See all" opens the store. */
export function FeaturedRewards() {
  const [items, setItems] = useState<Reward[]>([]);

  useEffect(() => {
    let active = true;
    void Promise.all([listRewards(), getBonusStatus().catch(() => NO_BONUS)])
      .then(([list, bonus]) => {
        if (!active) return;
        // Never show something this student cannot get: new-member offers are only for new members who have not claimed them yet.
        const live = list.filter((r) => r.active && r.stock !== 0 && (!r.isBonus || (bonus.eligible && isOfferLive(r) && !bonus.claimed.includes(r.id))));
        // offers and new things first, then the rest by price
        const rank = (r: Reward) => (badge(r) ? 0 : 1);
        setItems(live.slice().sort((a, b) => rank(a) - rank(b)).slice(0, 8));
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);

  if (items.length === 0) return null;
  return (
    <section className="featured" aria-label="Featured rewards">
      <header className="featured__head">
        <h2>Featured rewards</h2>
        <Link to="/rewards">See all →</Link>
      </header>
      <ul className="featured__rail">
        {items.map((r) => {
          const tag = badge(r);
          return (
            <li key={r.id}>
              <button type="button" className="featured__card" onClick={() => navigate(`/rewards/${r.id}`)}>
                <span className="featured__media">
                  {r.imagePath ? <img src={pictureUrl(r.imagePath)} alt="" loading="lazy" decoding="async" /> : <CardArt />}
                  {tag && <span className="featured__tag">{tag}</span>}
                </span>
                <span className="featured__name">{r.name}</span>
                <span className="featured__cost">{priceOf(r).toLocaleString()} pts</span>
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
