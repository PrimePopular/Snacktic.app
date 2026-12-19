import { useEffect, useState } from 'react';
import { trackOpen } from '../../features/badges/badgeService';
import { navigate } from '../../core/router';
import { useAuth } from '../../features/authentication';
import { listGalleryGames, Medal, reportGalleryLevel } from '../../features/gallery';
import type { GalleryGame } from '../../features/gallery';
import { notifyPointsChanged } from '../../features/points';
import { GameFrame } from '../../games/shared/GameFrame';
import { Button, EmptyState, Loading, Mascot, Modal } from '../../shared/components';

/** Plays one gallery game. The game says "level N done"; the server checks it and remembers it. */
export default function GalleryPlayPage({ id }: { id: string }) {
  const { profile } = useAuth();
  const user = profile;
  const [game, setGame] = useState<GalleryGame | null | undefined>(undefined);
  const [notice, setNotice] = useState<string | null>(null);
  const [earned, setEarned] = useState<{ name: string; points: number; serial: number | null } | null>(null);

  useEffect(() => {
    let alive = true;
    void listGalleryGames().then((all) => alive && setGame(all.find((g) => g.id === id) ?? null));
    return () => { alive = false; };
  }, [id, user?.id]);

  useEffect(() => { trackOpen('game', id); }, [id]);

  if (game === undefined) return <Loading label="Opening your game" />;
  if (game === null) return <EmptyState title="That game isn't available" action={<Button to="/gallery">Back to the gallery</Button>}>It may have been switched off.</EmptyState>;
  if (!user) return <EmptyState title="Sign in to play" action={<Button to="/profile">Sign in</Button>}>Your levels and badges are saved to your account.</EmptyState>;

  const start = game.completed ? 0 : game.levelReached;
  return (
    <>
      <Modal open={earned !== null} onClose={() => setEarned(null)} labelledBy="badge-earned-title">
        {earned && (
          <div className="badge-earned">
            {earned.name ? <Medal emoji={game.badgeEmoji} color={game.badgeColor} size={96} seed={game.id} /> : <Mascot pose="yay" size={110} />}
            <h2 id="badge-earned-title">You finished {game.title}!</h2>
            <p>{earned.name ? `You earned the "${earned.name}" badge${earned.serial ? ` (No. ${earned.serial}${game.badgeLimit ? ` of ${game.badgeLimit}` : ''})` : ''}` : game.badgeName ? 'All the badges for this game have been given out, but well done' : 'Well done'}{earned.points > 0 ? ` and ${earned.points} Crumb Points.` : '.'}</p>
            <Button to="/profile">See my badges</Button>
            <Button variant="secondary" onClick={() => setEarned(null)}>Keep playing</Button>
          </div>
        )}
      </Modal>
      <GameFrame
      src={`/games/${game.file}?start=${start}`}
      title={game.title}
      notice={notice}
      onLeave={() => navigate('/gallery')}
      onMessage={(m, send) => {
        if (m.type !== 'level' || typeof m.level !== 'number') return;
        const level = m.level;
        reportGalleryLevel(game.id, level)
          .then((r) => {
            send({ type: 'level-saved', level: r.levelReached });
            if (r.completed && (r.points > 0 || r.badge)) {
              setEarned({ name: r.badge, points: r.points, serial: r.badgeSerial });
              if (r.points > 0) notifyPointsChanged();
            }
          })
          .catch((e: unknown) => {
            const text = e instanceof Error ? e.message : '';
            if (text.startsWith('Too fast')) send({ type: 'level-error' });
            else setNotice(text || "Couldn't save that level.");
          });
      }}
      />
    </>
  );
}
