import { Fragment, useEffect, useState } from 'react';
import { Link } from '../../core/router';
import { AdSlot } from '../../features/ads';
import { listGalleryGames, listMyBadges, Medal } from '../../features/gallery';
import type { Badge } from '../../features/gallery';
import type { GalleryGame } from '../../features/gallery';
import { useAuth } from '../../features/authentication';
import { Button, EmptyState, Loading, Modal, PageHeader } from '../../shared/components';
import './gallery.css';
import './arcade.css';

const levelWord: Record<GalleryGame['difficulty'], string> = { easy: 'Easy', medium: 'Medium', hard: 'Hard' };

/** The Game gallery: finish every level of a game to earn points and a badge. */
export default function GalleryPage() {
  const { profile } = useAuth();
  const user = profile;
  const [games, setGames] = useState<GalleryGame[] | null>(null);
  const [badges, setBadges] = useState<Badge[]>([]);
  const introKey = `snacktic.galleryIntro.${user?.id ?? 'guest'}`;
  const [intro, setIntro] = useState(() => {
    try { return !localStorage.getItem(introKey); } catch { return false; }
  });
  function closeIntro() {
    setIntro(false);
    try { localStorage.setItem(introKey, '1'); } catch { /* ignore */ }
  }

  useEffect(() => {
    let alive = true;
    void listGalleryGames().then((g) => alive && setGames(g));
    void listMyBadges().then((b) => alive && setBadges(b));
    return () => { alive = false; };
  }, [user?.id]);

  if (games === null) return <Loading label="Opening the gallery" />;

  return (
    <>
      <Modal open={intro} onClose={closeIntro} labelledBy="gallery-intro-title">
        <div className="gallery-intro">
          <h2 id="gallery-intro-title">Welcome to the Game gallery</h2>
          <p>Complete games here. Finish every level to earn Crumb Points and a badge. Your levels are saved, so you can stop and carry on any time.</p>
          <Button onClick={closeIntro}>Got it</Button>
        </div>
      </Modal>
      <PageHeader tone="rose" title="Game gallery" description="Finish every level of a game to earn points and a badge." />
      {!user && <p className="text-secondary">Sign in to save your levels and collect badges.</p>}
      {badges.length > 0 && (
        <section aria-label="Your badges" className="gallery-badges">
          {badges.map((b) => (
            <span key={b.gameId} className="gallery-badge"><Medal emoji={b.emoji} color={b.color} size={28} seed={b.gameId} />{b.name}</span>
          ))}
        </section>
      )}
      {games.length === 0 ? (
        <EmptyState title="No games here yet" action={<Button to="/games">Back to games</Button>}>New gallery games are on the way.</EmptyState>
      ) : (
        <>
          <ul className="ax-grid gallery-grid">
            {games.map((g, i) => (
              <Fragment key={g.id}>
                <li style={{ ['--i' as string]: i }}>
                  <Link to={`/gallery/${g.id}`} className="ax-poster ax-poster--g" aria-label={`${g.completed ? 'Play again' : g.levelReached > 0 ? 'Continue' : 'Play'} ${g.title}`}>
                    <span className="ax-poster__art" style={{ background: `linear-gradient(135deg, ${g.badgeColor}, color-mix(in srgb, ${g.badgeColor} 55%, #000))` }}>
                      <span className="ax-poster__emoji" aria-hidden="true">{g.badgeEmoji}</span>
                      {g.completed && <span className="gallery-done">Done</span>}
                    </span>
                    <span className="ax-poster__text">
                      <strong>{g.title}</strong>
                      <span>{g.completed ? `All ${g.levels} levels finished` : `${g.levelReached} of ${g.levels} levels · ${levelWord[g.difficulty]}`}</span>
                    </span>
                    <span className="ax-bar" role="progressbar" aria-valuemin={0} aria-valuemax={g.levels} aria-valuenow={g.levelReached} aria-label="Levels finished"><i style={{ width: `${(g.levelReached / g.levels) * 100}%`, background: g.badgeColor }} /></span>
                    <span className="ax-poster__go" aria-hidden="true">{g.completed ? 'Again' : g.levelReached > 0 ? 'Continue' : 'Play'}</span>
                  </Link>
                </li>
                {(i + 1) % 4 === 0 && <li className="gallery-ad"><AdSlot /></li>}
              </Fragment>
            ))}
          </ul>
          <AdSlot />
        </>
      )}
    </>
  );
}
