import { useCallback, useEffect, useRef, useState } from 'react';
import type { CSSProperties } from 'react';
import { Link, navigate } from '../../core/router';
import { canUseCodes, cancelDuoMatch, duoClaimTimeout, duoMove, getDuoMatch } from '../../features/duo';
import type { DuoMatch } from '../../features/duo';
import { notifyPointsChanged } from '../../features/points';
import { shareContent } from '../../features/feed/share';
import { QrCode } from '../../features/find-a-friend/QrCode';
import { duoJoinLink } from '../../features/duo';
import { Button, Card, Loading } from '../../shared/components';
import { PtHost } from './PtHost';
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
  const [codesOk, setCodesOk] = useState(false);
  useEffect(() => { let alive = true; void canUseCodes().then((ok) => alive && setCodesOk(ok)); return () => { alive = false; }; }, []);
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
  const waitStart = useRef(0);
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
      // Waiting for the other player: ask every 2 s at first, then ease off to 4 s if they take a long time. Every ask is a request to the server.
      if (!waitStart.current || (now && now.turn === now.seat)) waitStart.current = Date.now();
      const waited = Date.now() - waitStart.current;
      const delay = !now ? 1500 : now.status === 'waiting' ? 3000 : now.turn === now.seat ? 5000 : waited > 30000 ? 4000 : 2000;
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
      <section className="pt duo-wait">
        <Link to="/duo/game/crumb-four" className="duo-back">‹ Back</Link>
        <PtHost expression="think" text="Waiting for your friend. Let them scan this!" />
        <div className="duo-qr"><QrCode value={duoJoinLink(match.code ?? '')} label="QR code to join this match" /></div>
        {codesOk && (
          <>
            <p className="pt-small">Far away? They can type this code:</p>
            <p className="duo-code" aria-label="Match code">{match.code}</p>
            <Button onClick={() => void shareContent('Play Crumb Four with me on Snacktic', `Play Crumb Four with me on Snacktic. Open this link: ${duoJoinLink(match.code ?? '')} (or open Games, Play Together, and type ${match.code}).`)}>Send the link</Button>
          </>
        )}
        <Button variant="secondary" onClick={() => void cancelDuoMatch(id).then(() => navigate('/duo'))}>Cancel</Button>
        <p className="pt-small">This QR works for 3 minutes.</p>
      </section>
    );
  }
  if (match.status === 'cancelled') return (
      <section className="pt">
        <PtHost expression="sad" text="This match was closed." />
        <Button to="/duo">Back to Play Together</Button>
      </section>
    );

  const finished = match.status === 'finished';
  const iWon = finished && match.winnerSeat === match.seat;
  const banner = finished
    ? match.result === 'draw' ? "It's a draw." : iWon ? (match.result === 'forfeit' ? `${opponent ?? 'Your friend'} left. You win!` : 'You won!') : `${opponent ?? 'Your friend'} won this one.`
    : myTurn ? 'Your turn' : `${opponent ?? 'Your friend'} is thinking…`;

  return (
    <section className="pt duo-match" aria-label="Crumb Four match">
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
      <PtHost expression={finished ? (match.result === 'draw' ? 'wow' : iWon ? 'sparkle' : 'sad') : myTurn ? 'wink' : 'think'} text={banner} size={84} />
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
          : <p className="pt-small">If {opponent ?? 'your friend'} does not move in {left}s you can end the match.</p>
      )}
      {finished && (
        <div className="duo-end">
          <p>{match.myPoints > 0 ? `You earned ${match.myPoints} Crumb Points.` : 'No points this time (daily limit reached or you left the match).'}</p>
          <Button to="/duo">Play another</Button>
          <Button variant="secondary" to="/games">Back to games</Button>
        </div>
      )}
    </section>
  );
}
