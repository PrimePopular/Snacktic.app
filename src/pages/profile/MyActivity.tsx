import { useState } from 'react';
import type { SyntheticEvent } from 'react';
import { listGalleryGames } from '../../features/gallery';
import type { GalleryGame } from '../../features/gallery';
import { CodeBox } from '../rewards/CodeBox';
import { isLinkUrl, kindLabels, listHistory, listMyDigitalPurchases, listMyRedemptions } from '../../features/points';
import type { DigitalPurchase, PointsTransaction, Redemption } from '../../features/points';
import { Button, Card } from '../../shared/components';

const dateFormat = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });

const statusLabel: Record<Redemption['status'], string> = {
  pending: 'Waiting for the team to contact you',
  fulfilled: 'Handed over',
  cancelled: 'Cancelled and refunded',
};

/** Points activity, orders and digital rewards. Each part opens on tap and loads only then, so Profile stays short and quick. */
export function MyActivity({ bare = false }: { bare?: boolean }) {
  const [history, setHistory] = useState<PointsTransaction[] | null>(null);
  const [orders, setOrders] = useState<Redemption[] | null>(null);
  const [books, setBooks] = useState<DigitalPurchase[] | null>(null);
  const [games, setGames] = useState<GalleryGame[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  function opened(event: SyntheticEvent<HTMLDetailsElement>) {
    return event.currentTarget.open;
  }

  function fail(err: unknown) {
    console.error('[profile] activity', err);
    setError('Could not load this. Check your connection and try again.');
  }

  const Wrap = bare ? 'div' : Card;
  const Inner = bare ? 'div' : 'details';
  return (
    <Wrap className={bare ? 'my-activity' : 'account-section my-activity'}>
      <Inner className="my-activity__all">
      {!bare && <summary><strong>My activity</strong> <span className="text-secondary text-small">points, games completed, orders, digital rewards</span></summary>}
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}

      <details onToggle={(e) => opened(e) && history === null && void listHistory().then(setHistory).catch(fail)}>
        <summary>Points activity</summary>
        {history === null ? (
          <p className="text-secondary">Loading…</p>
        ) : history.length === 0 ? (
          <p className="text-secondary">No activity yet. Your points will show up here.</p>
        ) : (
          <ul className="activity-list">
            {history.map((t) => (
              <li key={t.id} className="activity-row">
                <div>
                  <p className="activity-row__title">{kindLabels[t.kind]}</p>
                  <p className="text-xs text-secondary">
                    {t.note ? `${t.note} · ` : ''}
                    {dateFormat.format(new Date(t.createdAt))}
                  </p>
                </div>
                <span className={`activity-row__amount ${t.amount > 0 ? 'activity-row__amount--in' : 'activity-row__amount--out'}`}>
                  {t.amount > 0 ? '+' : ''}
                  {t.amount}
                </span>
              </li>
            ))}
          </ul>
        )}
      </details>

      <details onToggle={(e) => opened(e) && games === null && void listGalleryGames().then(setGames).catch(fail)}>
        <summary>Games completed</summary>
        {games === null ? (
          <p className="text-secondary">Loading…</p>
        ) : games.filter((g) => g.completed).length === 0 ? (
          <p className="text-secondary">No games completed yet. Try the Game gallery.</p>
        ) : (
          <ul className="activity-list">
            {games.filter((g) => g.completed).map((g) => (
              <li key={g.id} className="activity-row">
                <div>
                  <p className="activity-row__title">{g.title}</p>
                  <p className="text-xs text-secondary">All {g.levels} levels done{g.badgeName ? ` · ${g.badgeName} badge` : ''}</p>
                </div>
                <span className="activity-row__amount activity-row__amount--in">✓</span>
              </li>
            ))}
          </ul>
        )}
      </details>

      <details onToggle={(e) => opened(e) && orders === null && void listMyRedemptions().then(setOrders).catch(fail)}>
        <summary>My orders</summary>
        {orders === null ? (
          <p className="text-secondary">Loading…</p>
        ) : orders.length === 0 ? (
          <p className="text-secondary">No orders yet. Items you get in Rewards show here until they are handed over.</p>
        ) : (
          <ul className="activity-list">
            {orders.map((r) => (
              <li key={r.id} className="activity-row">
                <div>
                  <p className="activity-row__title">{r.rewardName}</p>
                  <p className="text-xs text-secondary">
                    {statusLabel[r.status]} · {dateFormat.format(new Date(r.createdAt))}
                  </p>
                </div>
                <span className="activity-row__amount activity-row__amount--out">-{r.pointsCost}</span>
              </li>
            ))}
          </ul>
        )}
      </details>

      <details onToggle={(e) => opened(e) && books === null && void listMyDigitalPurchases().then(setBooks).catch(fail)}>
        <summary>My digital rewards</summary>
        {books === null ? (
          <p className="text-secondary">Loading…</p>
        ) : books.length === 0 ? (
          <p className="text-secondary">No digital rewards yet. Get one in Rewards, under Digital.</p>
        ) : (
          <ul className="activity-list">
            {books.map((b) => (
              <li key={b.url} className="activity-row">
                <div>
                  <p className="activity-row__title">{b.title}</p>
                  <p className="text-xs text-secondary">{dateFormat.format(new Date(b.createdAt))}</p>
                </div>
                {isLinkUrl(b.url) ? <Button onClick={() => window.open(b.url, '_blank', 'noopener')}>Open</Button> : <CodeBox code={b.url} />}
              </li>
            ))}
          </ul>
        )}
      </details>
      </Inner>
    </Wrap>
  );
}
