import { useCallback, useEffect, useRef, useState } from 'react';
import type { CSSProperties } from 'react';
import { Link, navigate } from '../../core/router';
import { cancelDuoMatch, duoClaimTimeout, duoMove, getDuoMatch } from '../../features/duo';
import type { DuoMatch } from '../../features/duo';
import { notifyPointsChanged } from '../../features/points';
import { shareContent } from '../../features/feed/share';
import { QrCode } from '../../features/find-a-friend/QrCode';
import { duoJoinLink } from '../../features/duo';
import { Button, Card, Loading, Mascot } from '../../shared/components';
import './duo.css';

const TURN_SECONDS = 60;

/** A little shower of crumbs when you win. */
function Crumbs() {
  return (
    <div className="duo-crumbs" aria-hidden="true">
      {Array.from({ length: 24 }, (_, i) => <span key={i} style={{ left: `${(i * 37) % 100}%`, animationDelay: `${(i % 8) * 0.12}s`, background: i % 2 ? '#c97d34' : '#f3b765' }} />)}
    </div>
  );
}

/** One live match. The page asks the server for the board every second or so; the server checks every move. */
export default function DuoMatchPage({ id }: { id: string }) {
  const [match, setMatch] = useState<DuoMatch | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const paid = useRef(false);
  const matchRef = useRef<DuoMatch | null>(null);
  matchRef.current = match;

  const refresh = useCallback(async () => {
    try {
      const m = await getDuoMatch(id);
      setMatch(m);
      if (m.status === 'finished' && m.myPoints > 0 && !paid.current) {
        paid.current = true;
        notifyPointsChanged();
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Lost the connection.');
    }
  }, [id]);

  // Polling stays gentle: quick while waiting for the other player's move, slow when it is my turn or I am waiting for a friend to scan.
  useEffect(() => {
    let stopped = false;
    let timer = 0;
    const tick = async () => {
      const m = matchRef.current;
      const visible = document.visibilityState === 'visible';
      const done = m && (m.status === 'finished' || m.status === 'cancelled');
      if (visible && !done) await refresh();
      if (stopped) return;
      const now = matchRef.current;
      if (now && (now.status === 'finished' || now.status === 'cancelled')) return;
      const delay = !now ? 1200 : now.status === 'waiting' ? 2000 : now.turn === now.seat ? 4000 : 1200;
      timer = window.setTimeout(() => void tick(), delay);
    };
    void tick();
    return () => { stopped = true; window.clearTimeout(timer); };
  }, [refresh]);

  async function drop(column: number) {
    if (!match || match.status !== 'playing' || match.turn !== match.seat || busy) return;
    setBusy(true);
    setError(null);
    try {
      setMatch(await duoMove(id, column));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'That move did not work.');
    } finally {
      setBusy(false);
    }
  }

  async function claim() {
    try {
      setMatch(await duoClaimTimeout(id));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not end the match.');
    }
  }

  if (!match) return error ? <Card><p role="alert" className="text-error">{error}</p><Button to="/duo">Back</Button></Card> : <Loading label="Opening your match" />;

  const opponent = match.seat === 1 ? match.guest : match.host;
  const myTurn = match.status === 'playing' && match.turn === match.seat;
  const left = Math.max(0, TURN_SECONDS - match.secondsSinceMove);

  if (match.status === 'waiting') {
    return (
      <Card className="duo-wait">
        <Link to="/duo/game/crumb-four" className="duo-back">‹ Back</Link>
        <Mascot pose="sleepy" size={84} />
        <h2>Let your friend scan this</h2>
        <div className="duo-qr"><QrCode value={duoJoinLink(match.code ?? '')} label="QR code to join this match" /></div>
        <p className="text-secondary text-small">They point their phone camera at it. No camera? They can type this code instead:</p>
        <p className="duo-code" aria-label="Match code">{match.code}</p>
        <p className="text-secondary text-small">The match starts the moment they join. The code works for 10 minutes.</p>
        <Button onClick={() => void shareContent('Play Crumb Four with me on Snacktic', `Play Crumb Four with me on Snacktic. Open this link: ${duoJoinLink(match.code ?? '')} (or open Games, Play Together, and type ${match.code}).`)}>Send the link</Button>
        <Button variant="secondary" onClick={() => void cancelDuoMatch(id).then(() => navigate('/duo'))}>Cancel</Button>
      </Card>
    );
  }
  if (match.status === 'cancelled') return <Card><p>This match was closed.</p><Button to="/duo">Back</Button></Card>;

  const finished = match.status === 'finished';
  const iWon = finished && match.winnerSeat === match.seat;
  const banner = finished
    ? match.result === 'draw' ? "It's a draw." : iWon ? (match.result === 'forfeit' ? `${opponent ?? 'Your friend'} left. You win!` : 'You won!') : `${opponent ?? 'Your friend'} won this one.`
    : myTurn ? 'Your turn' : `${opponent ?? 'Your friend'} is thinking…`;

  return (
    <section className="duo-match" aria-label="Crumb Four match">
      <Link to="/duo" className="duo-back">‹ Play Together</Link>
      <div className="duo-players">
        {[1, 2].map((n) => {
          const name = n === 1 ? match.host : match.guest;
          const turn = match.turn === n && !finished;
          return (
            <span key={n} className={`duo-player duo-player--${n}${turn ? ' is-turn' : ''}`}>
              <b className={`duo-disc duo-disc--${n} duo-player__disc`} aria-hidden="true" />
              <span className="duo-player__name">{name ?? `Player ${n}`}</span>
              <span className="duo-player__tag">{match.seat === n ? 'You' : 'Friend'}</span>
            </span>
          );
        })}
      </div>
      {finished && match.result !== 'draw' && iWon && <Crumbs />}
      <p className={`duo-banner${myTurn ? ' duo-banner--me' : ''}`} role="status">{banner}</p>
      <div className="duo-board" role="grid" aria-label="Board">
        {Array.from({ length: 7 }, (_, c) => (
          <button key={c} type="button" className="duo-col" onClick={() => void drop(c)} disabled={!myTurn || busy} aria-label={`Drop in column ${c + 1}`}>
            {Array.from({ length: 6 }, (_, r) => {
              const cell = match.board[r * 7 + c];
              return <span key={r} className="duo-cell"><b className={cell === '1' ? 'duo-disc duo-disc--1' : cell === '2' ? 'duo-disc duo-disc--2' : 'duo-disc-none'} style={{ '--r': r + 1 } as CSSProperties} /></span>;
            })}
          </button>
        ))}
      </div>
      {error && <p role="alert" className="text-error">{error}</p>}
      {!finished && !myTurn && (
        left === 0
          ? <Button onClick={() => void claim()}>They left. End the match and win</Button>
          : <p className="text-small text-secondary">If {opponent ?? 'your friend'} does not move in {left}s you can end the match.</p>
      )}
      {finished && (
        <Card className="duo-end">
          <Mascot pose={match.result === 'draw' ? 'hm' : iWon ? 'yay' : 'ouch'} size={110} />
          <p>{match.myPoints > 0 ? `You earned ${match.myPoints} Crumb Points.` : 'No points this time (daily limit reached or you left the match).'}</p>
          <Button to="/duo">Play another</Button>
          <Button variant="secondary" to="/games">Back to games</Button>
        </Card>
      )}
    </section>
  );
}
