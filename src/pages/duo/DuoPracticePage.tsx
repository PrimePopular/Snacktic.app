import { navigate } from '../../core/router';
import { GameFrame } from '../../games/shared/GameFrame';

/** Practice against the computer. Nothing is saved and no points are given. Leaving goes back to the game's menu. */
export default function DuoPracticePage({ game }: { game: string }) {
  return <GameFrame src={`/games/${game}.html`} title="Play the computer" onLeave={() => navigate(`/duo/game/${game}`)} onMessage={() => undefined} />;
}
