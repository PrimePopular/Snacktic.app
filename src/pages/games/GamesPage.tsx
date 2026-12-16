import { useLiveFindFriend } from '../../features/find-a-friend';
import { AdCard, useRotatedAds } from '../../features/ads';
import { CrossEvent } from '../../features/events';
import { CrossBonus } from '../../features/bonus';
import { CrossFeature } from '../../features/cross';
import { useGameArt } from '../../features/gameart';
import { pictureUrl } from '../../services/pictures';
import { classicGames, classicSlots, isEventActive, specialEvents } from '../../games/registry';
import { useEffect, useId, useState } from 'react';
import { Link } from '../../core/router';
import { listGalleryGames } from '../../features/gallery';
import { Button, Card, Modal } from '../../shared/components';
import './games.css';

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
  const [introOpen, setIntroOpen] = useState(false);
  const [galleryCount, setGalleryCount] = useState(0);
  const introId = useId();
  useEffect(() => {
    let alive = true;
    void listGalleryGames().then((g) => alive && setGalleryCount(g.length));
    return () => { alive = false; };
  }, []);

  return (
    <>
      <header className="games-hero">
        <h1>Games</h1>
        <p>Play, earn Crumb Points, and beat your friends.</p>
      </header>

      <section className="games-section" aria-labelledby="classic-heading">
        <h2 id="classic-heading">Classic games</h2>
        <ul className="slot-grid" data-tour="game-grid">
          {classicSlots.map((item) => {
            const { slot, plannedName } = item;
            const game = classicGames.find((g) => g.slot === slot);
            return (
              <li key={slot}>
                {game ? (
                  <Card as="article" className="slot-card slot-card--compact">
                    <div className={`slot-card__art slot-card__art--${slot}`}>
                      {art[game.id] ? <img src={pictureUrl(art[game.id])} alt="" loading="lazy" decoding="async" /> : <span className="slot-card__emoji" aria-hidden="true">{gameEmoji[game.id] ?? '🎮'}</span>}
                    </div>
                    <h3>{game.title}</h3>
                    <p className="slot-card__tag">{game.summary}</p>
                    <Button to={`/games/${game.id}`}>Play</Button>
                  </Card>
                ) : (
                  <div className="slot-card slot-card--empty slot-card--compact">
                    <div className="slot-card__art slot-card__art--empty" aria-hidden="true" />
                    <h3>{plannedName}</h3>
                    <p className="text-secondary text-small">Coming soon</p>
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

      {galleryCount > 0 && (
        <section className="games-section" aria-label="Game gallery">
          <button type="button" className="gallery-entry" onClick={() => setIntroOpen(true)}>
            <span>
              <strong>Game gallery</strong>
              <span>Finish games, earn points and badges</span>
            </span>
            <span aria-hidden="true">🏅</span>
          </button>
          <Modal open={introOpen} onClose={() => setIntroOpen(false)} labelledBy={introId}>
            <div className="gallery-intro">
              <h2 id={introId}>Game gallery</h2>
              <p>Complete games here. Finish every level to earn Crumb Points and a badge. Your levels are saved, so you can stop and carry on any time.</p>
              <Button to="/gallery">Open the gallery</Button>
              <Button variant="secondary" onClick={() => setIntroOpen(false)}>Not now</Button>
            </div>
          </Modal>
        </section>
      )}

      <section className="games-section" aria-label="Play with a friend">
        <Link to="/duo" className="duo-teaser">
          <span className="duo-teaser__icon" aria-hidden="true">🤝</span>
          <div>
            <strong>2-player games</strong>
            <p>Connect 4 against a friend on their own phone. Both of you earn points.</p>
          </div>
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
