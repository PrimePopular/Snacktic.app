import { useEffect, useState } from 'react';
import { Link, navigate } from '../../core/router';
import { useAuth } from '../../features/authentication';
import { canUseCodes, DUO_GAMES, duoCodeFromQr, getMyActiveDuoMatch, joinDuoMatch } from '../../features/duo';
import type { DuoMatch } from '../../features/duo';
import { QrScanner } from '../../features/find-a-friend';
import { Button, EmptyState, TextField } from '../../shared/components';
import { PtHost } from './PtHost';
import './duo.css';
import '../games/arcade.css';

/** Play Together: the lobby. Every game you play with a friend lives here, one card each. */
export default function DuoPage() {
  const { profile } = useAuth();
  const [active, setActive] = useState<DuoMatch | null>(null);
  const [code, setCode] = useState('');
  const [codesOk, setCodesOk] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const signedIn = Boolean(profile);

  useEffect(() => {
    if (!signedIn) return;
    let alive = true;
    void getMyActiveDuoMatch().then((m) => alive && setActive(m));
    void canUseCodes().then((ok) => alive && setCodesOk(ok));
    return () => { alive = false; };
  }, [signedIn]);

  if (!signedIn) return <EmptyState title="Sign in to play together" action={<Button to="/profile">Sign in</Button>}>Matches are between two students, each on their own phone.</EmptyState>;

  async function join(joinCode: string = code, via: 'qr' | 'code' = 'code') {
    setBusy(true);
    setError(null);
    try {
      navigate(`/duo/${(await joinDuoMatch(joinCode, via)).id}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not join that match.');
      setBusy(false);
    }
  }

  return (
    <section className="pt">
      <PtHost expression="happy" text="Who are we playing with today?" size={104} />
      {active && (
        <Link to={`/duo/${active.id}`} className="duo-resume">
          <span aria-hidden="true">{active.status === 'waiting' ? '⏳' : '🎮'}</span>
          <span>
            <strong>{active.status === 'waiting' ? 'Your match is waiting for a friend' : 'Your match is live'}</strong>
            <span>{active.status === 'waiting' ? 'Tap to show the QR code again' : 'Tap to get back in'}</span>
          </span>
        </Link>
      )}
      <ol className="pt-steps" aria-label="How Play Together works">
        <li><span aria-hidden="true">📱</span><b>Pick a game</b>Choose below</li>
        <li><span aria-hidden="true">🔳</span><b>Show or scan</b>One QR code</li>
        <li><span aria-hidden="true">🏆</span><b>Play</b>Both earn points</li>
      </ol>
      <ul className="pt-tiles" aria-label="Games to play together">
        {DUO_GAMES.map((g) => (
          <li key={g.id}>
            {g.ready ? (
              <Link to={`/duo/game/${g.id}`} className="pt-tile">
                <span className="pt-tile__art" style={{ background: g.art }} aria-hidden="true">{g.emoji}</span>
                <strong>{g.name}</strong>
                <span className="pt-tile__go">Play</span>
              </Link>
            ) : (
              <div className="pt-tile pt-tile--soon">
                <span className="pt-tile__art" style={{ background: g.art }} aria-hidden="true">{g.emoji}</span>
                <strong>{g.name}</strong>
                <span className="pt-tile__go">Soon</span>
              </div>
            )}
          </li>
        ))}
      </ul>
      {scanning ? (
        <div className="pt-scan">
          <QrScanner parse={duoCodeFromQr} hint="Point the camera at your friend's Play Together QR code." onCode={(c) => { setScanning(false); void join(c, 'qr'); }} onClose={() => setScanning(false)} />
        </div>
      ) : (
        <button type="button" className="pt-scanbtn" onClick={() => setScanning(true)}><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 8V5a1 1 0 0 1 1-1h3M16 4h3a1 1 0 0 1 1 1v3M20 16v3a1 1 0 0 1-1 1h-3M8 20H5a1 1 0 0 1-1-1v-3M4 12h16" /></svg>Scan a friend's QR code</button>
      )}
      {codesOk ? (
        <details className="pt-more">
          <summary>Got a code from a friend?</summary>
          <div className="pt-code">
            <TextField label="Their 6-digit code" inputMode="numeric" maxLength={6} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} />
            <Button disabled={busy || code.length !== 6} onClick={() => void join(code, 'code')}>Join</Button>
          </div>
        </details>
      ) : null}
      {error && <p role="alert" className="pt-error">{error}</p>}
      <details className="pt-more">
        <summary>The rules</summary>
        <p className="pt-small">Play on different phones. Only your first 3 matches a day with the same person earn points, so go and meet new people. Codes last 3 minutes.</p>
      </details>
    </section>
  );
}
