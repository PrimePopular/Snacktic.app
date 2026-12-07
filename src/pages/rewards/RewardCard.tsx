import { isDiscountLive, isOfferLive, priceOf } from '../../features/bonus';
import { CardArt } from '../../features/feed';
import { productTypeLabels } from '../../features/points';
import type { Reward } from '../../features/points';
import { pictureUrl } from '../../services/pictures';
import { Button } from '../../shared/components';

export interface RewardCardProps {
  reward: Reward;
  /** null for a visitor who is not signed in. */
  balance: number | null;
  ownedUrl?: string;
  suspended?: boolean;
  /** Is this person a new member who may claim Bonus Rewards? */
  eligible: boolean;
  claimed: boolean;
  /** Tapping the button. For a visitor this opens the "sign in first" sheet. */
  onGet: (reward: Reward) => void;
  /** Tapping anywhere on the card expands the reward to show everything. */
  onOpen?: (reward: Reward) => void;
}

/** What the main button says, and whether it can be pressed. Shared by the card and the expanded details. */
export function rewardAction(reward: Reward, balance: number | null, eligible: boolean, claimed: boolean): { label: string; disabled: boolean } {
  const bonus = reward.isBonus && isOfferLive(reward);
  const missing = balance === null ? 0 : priceOf(reward) - balance;
  if (balance === null) return { label: bonus ? 'Sign in to get this offer' : 'Sign in to get this', disabled: false };
  if (reward.stock === 0) return { label: 'Sold out', disabled: true };
  if (bonus && claimed) return { label: 'Already claimed', disabled: true };
  if (bonus && !eligible) return { label: 'For new members', disabled: true };
  if (missing > 0) return { label: `Need ${missing.toLocaleString()} more`, disabled: true };
  return { label: reward.kind === 'digital' ? 'Get it now' : 'Get this', disabled: false };
}

/** One item in the market. Compact, so many fit on a screen. Bonus Rewards show the special price beside the crossed-out normal one. */
export function RewardCard({ reward, balance, ownedUrl, suspended, eligible, claimed, onGet, onOpen }: RewardCardProps) {
  const bonus = reward.isBonus && isOfferLive(reward);
  const price = priceOf(reward);
  const discount = isDiscountLive(reward) ? reward.discountPercent : null;

  const { label, disabled } = rewardAction(reward, balance, eligible, claimed);

  const soldOut = reward.stock === 0;
  const open = onOpen ? () => onOpen(reward) : undefined;

  return (
    <article
      className={`reward-card${bonus ? ' reward-card--bonus' : ''}${open ? ' reward-card--tap' : ''}`}
      onClick={open}
      onKeyDown={open ? (e) => { if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); open(); } } : undefined}
      role={open ? 'button' : undefined}
      tabIndex={open ? 0 : undefined}
      aria-label={open ? `${reward.name}, ${price.toLocaleString()} points. Open details` : undefined}
    >
      <div className="reward-card__media feed-card__media--tint0">
        {reward.imagePath ? <img src={pictureUrl(reward.imagePath)} alt="" loading="lazy" decoding="async" /> : <CardArt />}
        <span className="reward-card__cost">
          {price.toLocaleString()} pts
          {(bonus || discount !== null) && <span className="reward-card__was">{reward.costPoints.toLocaleString()}</span>}
        </span>
        {soldOut ? <span className="reward-card__tag">Sold out</span> : bonus ? <span className="reward-card__tag reward-card__tag--bonus">Bonus</span> : discount !== null ? <span className="reward-card__tag reward-card__tag--bonus">{discount}% off</span> : reward.kind === 'digital' && <span className="reward-card__tag">{productTypeLabels[reward.productType]}</span>}
      </div>
      <div className="reward-card__body">
        <h3>{reward.name}</h3>
        {reward.stock !== null && reward.stock > 0 && reward.stock <= 5 && <p className="text-small reward-card__low">Only {reward.stock} left</p>}
        {ownedUrl ? (
          <Button onClick={(e) => { e.stopPropagation(); window.open(ownedUrl, '_blank', 'noopener'); }}>Open</Button>
        ) : (
          !open && (
            <Button disabled={disabled || Boolean(suspended)} onClick={() => onGet(reward)}>
              {label}
            </Button>
          )
        )}
      </div>
    </article>
  );
}
