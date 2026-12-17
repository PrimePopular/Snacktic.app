import { useEffect, useState } from 'react';
import { Link, navigate } from '../../core/router';
import { useAuth } from '../../features/authentication';
import { DUO_GAMES, getMyActiveDuoMatch, joinDuoMatch } from '../../features/duo';
import type { DuoMatch } from '../../features/duo';
import { Button, Card, EmptyState, PageHeader, TextField } from '../../shared/components';
import './duo.css';

/** Play Together: the lobby. Every game you play with a friend lives here, one card each. */
export default function DuoPage() {
  const { profile } = useAuth();
  const [active, setActive] = useState<DuoMatch | null>(null);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const signedIn = Boolean(profile);

  useEffect(() => {
    if (!signedIn) return;
    let alive = true;
    void getMyActiveDuoMatch().then((m) => alive && setActive(m));
    return () => { alive = false; };
  }, [signedIn]);

  if (!signedIn) return <EmptyState title="Sign in to play together" action={<Button to="/profile">Sign in</Button>}>Matches are between two students, each on their own phone.</EmptyState>;

  async function join() {
    setBusy(true);
    setError(null);
    try {
      navigate(`/duo/${(await joinDuoMatch(code)).id}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not join that match.');
      setBusy(false);
    }
  }

  return (
    <>
      <PageHeader tone="rose" title="Play Together" description="Games for two. Meet a friend, scan, play, and both of you earn points." />
      {active && (
        <Link to={`/duo/${active.id}`} className="duo-resume">
          <span aria-hidden="true">{active.status === 'waiting' ? '⏳' : '🎮'}</span>
          <span>
            <strong>{active.status === 'waiting' ? 'Your match is waiting for a friend' : 'Your match is live'}</strong>
            <span>{active.status === 'waiting' ? 'Tap to show the QR code again' : 'Tap to get back in'}</span>
          </span>
        </Link>
      )}
      <ul className="duo-games" aria-label="Games to play together">
        {DUO_GAMES.map((g) => (
          <li key={g.id}>
            {g.ready ? (
              <Link to={`/duo/game/${g.id}`} className="duo-game">
                <span className="duo-game__art" style={{ background: g.art }} aria-hidden="true">{g.emoji}</span>
                <span className="duo-game__text"><strong>{g.name}</strong><span>{g.blurb}</span></span>
                <span className="duo-game__go" aria-hidden="true">›</span>
              </Link>
            ) : (
              <div className="duo-game duo-game--soon">
                <span className="duo-game__art" style={{ background: g.art }} aria-hidden="true">{g.emoji}</span>
                <span className="duo-game__text"><strong>{g.name}</strong><span>{g.blurb}</span></span>
              </div>
            )}
          </li>
        ))}
      </ul>
      <details className="duo-code-box">
        <summary>Got a code from a friend?</summary>
        <Card className="duo-card">
          <TextField label="Their 6-digit code" inputMode="numeric" maxLength={6} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} />
          <Button disabled={busy || code.length !== 6} onClick={() => void join()}>Join</Button>
        </Card>
      </details>
      {error && <p role="alert" className="text-error">{error}</p>}
      <details className="duo-rules">
        <summary>The rules</summary>
        <p className="text-small text-secondary">You must be on different phones. You can play the same person as often as you like, but only your first 3 matches a day with the same person earn points, so go and meet new people. Codes last 10 minutes.</p>
      </details>
    </>
  );
}
