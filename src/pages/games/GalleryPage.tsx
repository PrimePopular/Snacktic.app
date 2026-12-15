import { useEffect, useState } from 'react';
import { listGalleryGames } from '../../features/gallery';
import type { GalleryGame } from '../../features/gallery';
import { useAuth } from '../../features/authentication';
import { Button, Card, EmptyState, Loading, PageHeader } from '../../shared/components';
import './gallery.css';

const levelWord: Record<GalleryGame['difficulty'], string> = { easy: 'Easy', medium: 'Medium', hard: 'Hard' };

/** The Game gallery: finish every level of a game to earn points and a badge. */
export default function GalleryPage() {
  const { profile } = useAuth();
  const user = profile;
  const [games, setGames] = useState<GalleryGame[] | null>(null);

  useEffect(() => {
    let alive = true;
    void listGalleryGames().then((g) => alive && setGames(g));
    return () => { alive = false; };
  }, [user?.id]);

  if (games === null) return <Loading label="Opening the gallery" />;
  const badges = games.filter((g) => g.completed && g.badgeName);

  return (
    <>
      <PageHeader tone="rose" title="Game gallery" description="Finish every level of a game to earn points and a badge." />
      {!user && <p className="text-secondary">Sign in to save your levels and collect badges.</p>}
      {badges.length > 0 && (
        <section aria-label="Your badges" className="gallery-badges">
          {badges.map((g) => <span key={g.id} className="gallery-badge">🏅 {g.badgeName}</span>)}
        </section>
      )}
      {games.length === 0 ? (
        <EmptyState title="No games here yet" action={<Button to="/games">Back to games</Button>}>New gallery games are on the way.</EmptyState>
      ) : (
        <ul className="gallery-list">
          {games.map((g) => (
            <li key={g.id}>
              <Card as="article" className="gallery-card">
                <div className="gallery-card__top">
                  <h3>{g.title}</h3>
                  <span className="badge">{levelWord[g.difficulty]}</span>
                </div>
                {g.summary && <p className="text-secondary text-small">{g.summary}</p>}
                <div className="progress-bar" role="progressbar" aria-valuemin={0} aria-valuemax={g.levels} aria-valuenow={g.levelReached} aria-label="Levels finished">
                  <span style={{ width: `${(g.levelReached / g.levels) * 100}%` }} />
                </div>
                <p className="text-small">
                  {g.completed ? `Finished all ${g.levels} levels${g.badgeName ? ` · Badge: ${g.badgeName}` : ''}` : `${g.levelReached} of ${g.levels} levels · Finish it for ${g.completionPoints} Crumb Points${g.badgeName ? ' and a badge' : ''}`}
                </p>
                <Button to={`/gallery/${g.id}`}>{g.completed ? 'Play again' : g.levelReached > 0 ? 'Continue' : 'Play'}</Button>
              </Card>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
