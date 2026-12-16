import { navigate } from '../../core/router';
import { GameFrame } from '../../games/shared/GameFrame';

/** Crumb Four against the computer. Nothing is saved and no points are given. */
export default function DuoPracticePage() {
  return <GameFrame src="/games/crumb-four.html" title="Crumb Four practice" onLeave={() => navigate('/duo')} onMessage={() => undefined} />;
}
