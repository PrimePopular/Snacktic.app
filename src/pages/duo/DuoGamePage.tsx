import { useState } from 'react';
import { Link, navigate } from '../../core/router';
import { useAuth } from '../../features/authentication';
import { createDuoMatch, DUO_GAMES } from '../../features/duo';
import { Button, EmptyState, Modal } from '../../shared/components';
import { PtHost } from './PtHost';
import './duo.css';
import '../games/arcade.css';

/** One game's menu inside Play Together: play a friend, play the computer, how to play. */
export default function DuoGamePage({ game }: { game: string }) {
  const { profile } = useAuth();
  const info = DUO_GAMES.find((g) => g.id === game && g.ready);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [how, setHow] = useState(false);
  if (!info) return <EmptyState title="Game not found" action={<Button to="/duo">Back to Play Together</Button>}>That game is not available.</EmptyState>;

  async function friend() {
    setBusy(true);
    setError(null);
    try {
      navigate(`/duo/${(await createDuoMatch()).id}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not start a match.');
      setBusy(false);
    }
  }

  return (
    <section className="pt duo-menu">
      <Link to="/duo" className="duo-back">‹ Play Together</Link>
      <div className="duo-menu__hero" style={{ background: info.art }}>
        <span aria-hidden="true">{info.emoji}</span>
        <h1>{info.name}</h1>
        <p>{info.blurb}</p>
      </div>
      <PtHost expression="wink" text="Pick how you want to play!" size={84} />
      <div className="duo-options">
        <button type="button" className="duo-option duo-option--main" disabled={busy || !profile} onClick={() => void friend()}>
          <span aria-hidden="true">🤝</span>
          <span><strong>Play a friend</strong><span>{profile ? 'Show a QR code. They scan it and you start. Earns points.' : 'Sign in to play a friend.'}</span></span>
        </button>
        <Link to={`/duo/game/${info.id}/computer`} className="duo-option">
          <span aria-hidden="true">🤖</span>
          <span><strong>Play the computer</strong><span>Practice with no points.</span></span>
        </Link>
        <button type="button" className="duo-option" onClick={() => setHow(true)}>
          <span aria-hidden="true">❓</span>
          <span><strong>How to play</strong><span>Four in a row wins.</span></span>
        </button>
      </div>
      {error && <p role="alert" className="text-error">{error}</p>}
      <Modal open={how} onClose={() => setHow(false)} labelledBy="duo-how-title">
        <div className="duo-how">
          <h2 id="duo-how-title">How to play</h2>
          <p>Take turns. Tap a column and your cookie drops to the lowest empty space.</p>
          <p>The first to line up <b>four</b> of their own, across, up or diagonally, wins.</p>
          <p>Block your friend when they have three in a line with a space they can reach. The middle column is the most useful.</p>
          <Button onClick={() => setHow(false)}>Got it</Button>
        </div>
      </Modal>
    </section>
  );
}
