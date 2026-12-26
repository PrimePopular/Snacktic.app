import { useLiveFindFriend } from '../../features/find-a-friend';
import { AdCard, useRotatedAds } from '../../features/ads';
import { CrossEvent } from '../../features/events';
import { CrossBonus } from '../../features/bonus';
import { CrossFeature } from '../../features/cross';
import { useGameArt } from '../../features/gameart';
import { pictureUrl } from '../../services/pictures';
import { classicGames, classicSlots, isEventActive, specialEvents } from '../../games/registry';
import { useEffect, useState } from 'react';
import { Link } from '../../core/router';
import { listGalleryGames } from '../../features/gallery';
import type { GalleryGame } from '../../features/gallery';
import { Button, Card } from '../../shared/components';
import './games.css';
import './arcade.css';

const gameEmoji: Record<string, string> = { crumbly: '🍪', 'crumb-quest': '🔤', 'cookie-wall-race': '🧱', fuse: '🧨' };

function formatDate(iso: string): string {
  return new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short' }).format(new Date(iso));
}

/**
 * The game-selection page. Two separate areas:
 *  - Classic games: four permanent slots.
 *  - Special events: limited-time campaigns that appear and disappear on their own.
 * Individual games live in src/games/<game-id>/, special events in src/special-events/.
 */
export default function GamesPage() {
  const activeEvents = specialEvents.filter((event) => isEventActive(event));
  const findFriend = useLiveFindFriend();
  const ads = useRotatedAds('games');
  const art = useGameArt();
  const [gallery, setGallery] = useState<GalleryGame[]>([]);
  useEffect(() => {
    let alive = true;
    void listGalleryGames().then((g) => alive && setGallery(g));
    return () => { alive = false; };
  }, []);
  const totalLevels = gallery.reduce((n, g) => n + g.levels, 0);
  const doneLevels = gallery.reduce((n, g) => n + Math.min(g.levels, g.levelReached), 0);
  const doneGames = gallery.filter((g) => g.completed).length;

  return (
    <>
      <header className="ax-head">
        <h1>Games</h1>
        <p>Play, earn Crumb Points and beat your friends.</p>
      </header>

      <section className="ax-section" aria-labelledby="classic-heading">
        <h2 id="classic-heading" className="ax-h2">Classic games</h2>
        <ul className="ax-grid" data-tour="game-grid">
          {classicSlots.map((item, i) => {
            const { slot, plannedName } = item;
            const game = classicGames.find((g) => g.slot === slot);
            const lead = i === 0 && Boolean(game);
            return (
              <li key={slot} className={lead ? 'ax-grid__lead' : undefined} style={{ ['--i' as string]: i }}>
                {game ? (
                  <Link to={`/games/${game.id}`} className={`ax-poster ax-poster--${slot}`} aria-label={`Play ${game.title}`}>
                    <span className="ax-poster__art">
                      {art[game.id] ? <img src={pictureUrl(art[game.id])} alt="" loading="lazy" decoding="async" /> : <span className="ax-poster__emoji" aria-hidden="true">{gameEmoji[game.id] ?? '🎮'}</span>}
                    </span>
                    <span className="ax-poster__text">
                      <strong>{game.title}</strong>
                      <span>{game.summary}</span>
                    </span>
                    <span className="ax-poster__go" aria-hidden="true">Play</span>
                  </Link>
                ) : (
                  <div className="ax-poster ax-poster--soon" aria-label={`${plannedName}, coming soon`}>
                    <span className="ax-poster__art" aria-hidden="true" />
                    <span className="ax-poster__text"><strong>{plannedName}</strong><span>Coming soon</span></span>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
        {ads[0] && (
          <div className="games-ad">
            <AdCard ad={ads[0]} />
          </div>
        )}
      </section>

      {gallery.length > 0 && (
        <section className="ax-section" aria-label="Game gallery">
          <Link to="/gallery" className="ax-gallery">
            <span className="ax-ring" style={{ ['--pct' as string]: `${Math.round((doneLevels / Math.max(1, totalLevels)) * 100)}%` }} aria-hidden="true"><b>{doneGames}</b><i>/{gallery.length}</i></span>
            <span className="ax-gallery__text">
              <strong>Game gallery</strong>
              <span>{doneGames === gallery.length ? 'Every game finished. Nice one.' : doneLevels > 0 ? `${doneLevels} levels done. Keep going for a badge.` : 'Finish every level of a game to win points and a badge.'}</span>
            </span>
            <span className="ax-chev" aria-hidden="true">›</span>
          </Link>
        </section>
      )}

      <section className="ax-section" aria-label="Play Together">
        <Link to="/duo" className="ax-duo">
          <span className="ax-duo__discs" aria-hidden="true"><i className="ax-duo__a" /><i className="ax-duo__b" /></span>
          <span className="ax-duo__text">
            <strong>Play Together</strong>
            <span>Scan a friend's phone and play. You both earn points.</span>
          </span>
          <span className="ax-chev" aria-hidden="true">›</span>
        </Link>
      </section>

      <CrossEvent />
      <CrossFeature section="games" />
      <CrossBonus section="games" />

      <section className="games-section" aria-labelledby="events-heading">
        <h2 id="events-heading">Special events</h2>
        <p className="text-secondary text-small">
          Limited-time games. They show up for a little while, then they're gone.
        </p>
        {activeEvents.length === 0 && !findFriend ? (
          <p className="events-none text-secondary">No special events right now. Check back soon.</p>
        ) : (
          <ul className="event-list">
            {findFriend && (
              <li>
                <Card as="article" tone="dark" className="event-card">
                  <span className="badge">Live now</span>
                  <h3>{findFriend.name}</h3>
                  <p>Scan friends' codes and earn Crumb Points for every friend you find.</p>
                  <p className="event-card__meta text-xs">Ends {formatDate(findFriend.endsAt)}</p>
                  <Button to="/find-a-friend">Join in</Button>
                </Card>
              </li>
            )}
            {activeEvents.map((event) => (
              <li key={event.id}>
                <Card as="article" tone="dark" className="event-card">
                  <span className="badge">Limited time</span>
                  <h3>{event.title}</h3>
                  <p>{event.summary}</p>
                  <p className="event-card__meta text-xs">Ends {formatDate(event.endsAt)}</p>
                  <Button to={`/games/events/${event.id}`}>Join in</Button>
                </Card>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
