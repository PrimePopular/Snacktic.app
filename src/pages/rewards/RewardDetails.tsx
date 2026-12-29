import { useEffect, useId } from 'react';
import { naira, voucherDeal } from '../../features/bonus/voucher';
import { endsText, isDiscountLive, isOfferLive, priceOf } from '../../features/bonus';
import { trackOpen } from '../../features/badges/badgeService';
import { CardArt } from '../../features/feed';
import { isLinkUrl, productTypeLabels, useRewardView } from '../../features/points';
import type { Reward } from '../../features/points';
import { shareCard } from '../../features/share/shareCard';
import { pictureUrl } from '../../services/pictures';
import { Button, Modal } from '../../shared/components';
import { GoalBar, goalFraction, rewardAction } from './RewardCard';

export interface RewardDetailsProps {
  /** The reward to show expanded, or null when closed. */
  reward: Reward | null;
  balance: number;
  ownedUrl?: string;
  suspended?: boolean;
  eligible: boolean;
  claimed: boolean;
  onClose: () => void;
  /** Pressing the main button: the caller closes this and starts the purchase. */
  onGet: (reward: Reward) => void;
}

/**
 * A reward opened up to show everything: the full description (cards cut it short), the price, how many are left, and the
 * same button as the card. While it is open, the app records that the student looked and for how long (see rewardViews.ts).
 */
export function RewardDetails({ reward, balance, ownedUrl, suspended, eligible, claimed, onClose, onGet }: RewardDetailsProps) {
  const titleId = useId();
  useRewardView(reward ? reward.id : null);
  const rewardId = reward ? reward.id : null;
  useEffect(() => { if (rewardId) trackOpen('reward', rewardId); }, [rewardId]);

  return (
    <Modal open={reward !== null} onClose={onClose} labelledBy={titleId} grow>
      {reward && <Body reward={reward} titleId={titleId} balance={balance} ownedUrl={ownedUrl} suspended={suspended} eligible={eligible} claimed={claimed} onClose={onClose} onGet={onGet} />}
    </Modal>
  );
}

function Body({ reward, titleId, balance, ownedUrl, suspended, eligible, claimed, onClose, onGet }: Omit<RewardDetailsProps, 'reward'> & { reward: Reward; titleId: string }) {
  const bonus = reward.isBonus && isOfferLive(reward);
  const discount = isDiscountLive(reward) ? reward.discountPercent : null;
  const price = priceOf(reward);
  const deal = voucherDeal(reward);
  const ends = bonus ? endsText(reward) : null;
  const { label, disabled } = rewardAction(reward, balance, eligible, claimed);
  const goal = goalFraction(reward, balance);

  return (
    <div className="buy-sheet reward-details">
      <div className="reward-card__media feed-card__media--tint0">{reward.imagePath ? <img src={pictureUrl(reward.imagePath)} alt="" decoding="async" /> : <CardArt />}</div>
      <h2 id={titleId}>{reward.name}</h2>
      {reward.description && <p className="reward-details__text">{reward.description}</p>}
      <p>
        <strong>{price.toLocaleString()} points</strong>
        {(bonus || discount !== null) && <span className="reward-card__was">{reward.costPoints.toLocaleString()} points</span>}
        {discount !== null && !bonus && <span className="text-small"> · {discount}% off</span>}
      </p>
      {deal && (
        <div className="voucher-deal">
          <p className="voucher-deal__item"><span className="reward-card__was">{naira(deal.was)}</span> <strong>{naira(deal.pay)}</strong> <span className="text-small">· {deal.percent}% off the item</span></p>
          <p className="text-secondary text-small">You are buying a voucher, not the item. After you buy it, you show the code to the vendor and pay them {naira(deal.pay)} for the item.</p>
        </div>
      )}
      <p className="text-secondary text-small">
        {reward.kind === 'digital' ? `${productTypeLabels[reward.productType]}. A digital reward, delivered at once.` : 'A physical reward, delivered in school.'}
      </p>
      {bonus && (
        <p className="text-small">
          <strong>New member offer{ends ? ` · ${ends}` : ''}</strong>
        </p>
      )}
      {reward.stock !== null && reward.stock > 0 && reward.stock <= 10 && (
        <p className="text-small">
          <strong>Only {reward.stock} left</strong>
        </p>
      )}
      {goal !== null && <GoalBar fraction={goal} />}
      <div className="buy-sheet__actions">
        {ownedUrl ? (
          isLinkUrl(ownedUrl) ? <Button onClick={() => window.open(ownedUrl, '_blank', 'noopener')}>Open</Button> : <p className="text-small">You have this. Your code is in Profile, under Activity.</p>
        ) : (
          <Button
            disabled={disabled || Boolean(suspended)}
            onClick={() => {
              onClose();
              onGet(reward);
            }}
          >
            {label}
          </Button>
        )}
        <Button variant="secondary" onClick={() => void shareCard({ kind: 'Reward', title: reward.name, imageUrl: reward.imagePath ? pictureUrl(reward.imagePath) : null, lines: [`${price.toLocaleString()} points`, 'Win it on Snacktic'] }, `${reward.name} for ${price.toLocaleString()} points on Snacktic.`)}>
          Share
        </Button>
        <Button variant="secondary" onClick={onClose}>
          Close
        </Button>
      </div>
    </div>
  );
}
