import { useEffect, useState } from 'react';
import { navigate } from '../../core/router';
import { useAuth } from '../../features/authentication';
import { listGalleryGames, reportGalleryLevel } from '../../features/gallery';
import type { GalleryGame } from '../../features/gallery';
import { notifyPointsChanged } from '../../features/points';
import { GameFrame } from '../../games/shared/GameFrame';
import { Button, EmptyState, Loading } from '../../shared/components';

/** Plays one gallery game. The game says "level N done"; the server checks it and remembers it. */
export default function GalleryPlayPage({ id }: { id: string }) {
  const { profile } = useAuth();
  const user = profile;
  const [game, setGame] = useState<GalleryGame | null | undefined>(undefined);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    void listGalleryGames().then((all) => alive && setGame(all.find((g) => g.id === id) ?? null));
    return () => { alive = false; };
  }, [id, user?.id]);

  if (game === undefined) return <Loading label="Opening your game" />;
  if (game === null) return <EmptyState title="That game isn't available" action={<Button to="/gallery">Back to the gallery</Button>}>It may have been switched off.</EmptyState>;
  if (!user) return <EmptyState title="Sign in to play" action={<Button to="/profile">Sign in</Button>}>Your levels and badges are saved to your account.</EmptyState>;

  const start = game.completed ? 0 : game.levelReached;
  return (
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
            if (r.completed && r.points > 0) {
              setNotice(`You did it! +${r.points} Crumb Points${r.badge ? ` and the "${r.badge}" badge` : ''}`);
              notifyPointsChanged();
            } else if (r.completed && r.badge) setNotice(`Finished! Badge: ${r.badge}`);
          })
          .catch((e: unknown) => {
            const text = e instanceof Error ? e.message : '';
            if (text.startsWith('Too fast')) send({ type: 'level-error' });
            else setNotice(text || "Couldn't save that level.");
          });
      }}
    />
  );
}
