import { useEffect, useState } from 'react';
import { AdFull, listLiveAds } from '../../features/ads';
import type { Ad } from '../../features/ads';
import { Button, Card } from '../../shared/components';

const SECONDS = 15;

interface RewardAdGateProps {
  title: string;
  /** Called once the ad has been on screen long enough and the student taps Continue. */
  onDone: () => void;
  onCancel: () => void;
}

/** Watch a short ad to earn a small in-game extra (for example +3 moves). Nothing is charged and no points change hands. */
export function RewardAdGate({ title, onDone, onCancel }: RewardAdGateProps) {
  const [ad, setAd] = useState<Ad | null>(null);
  const [missing, setMissing] = useState(false);
  const [started, setStarted] = useState(0);
  const [left, setLeft] = useState(SECONDS);

  useEffect(() => {
    let active = true;
    void listLiveAds()
      .then((ads) => {
        if (!active) return;
        const pick = ads[Math.floor(Math.random() * ads.length)];
        if (!pick) return setMissing(true);
        setAd(pick);
        setStarted(Date.now());
      })
      .catch(() => active && setMissing(true));
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!started) return;
    const tick = () => setLeft(Math.max(0, Math.ceil(SECONDS - (Date.now() - started) / 1000)));
    tick();
    const timer = window.setInterval(tick, 250);
    return () => window.clearInterval(timer);
  }, [started]);

  return (
    <div className="game-overlay game-overlay--top" role="dialog" aria-modal="true" aria-label={title}>
      <Card tone="warm" className="game-result">
        <h2 className="game-result__title">{title}</h2>
        {missing ? (
          <p className="text-secondary">There is no ad to show right now. Try again in a little while.</p>
        ) : !ad ? (
          <p className="text-secondary">Finding an ad…</p>
        ) : (
          <>
            <AdFull ad={ad} trackLink />
            <p className="text-secondary text-small">{left > 0 ? `Your reward unlocks in ${left} second${left === 1 ? '' : 's'}.` : 'Thanks for watching!'}</p>
          </>
        )}
        <div className="game-result__actions">
          <Button disabled={!ad || left > 0} onClick={onDone}>
            Continue
          </Button>
          <Button variant="secondary" onClick={onCancel}>
            Cancel
          </Button>
        </div>
      </Card>
    </div>
  );
}
