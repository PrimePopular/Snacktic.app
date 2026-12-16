import { useState } from 'react';
import { navigate } from '../../core/router';
import { useAuth } from '../../features/authentication';
import { createDuoMatch, joinDuoMatch } from '../../features/duo';
import { Button, Card, EmptyState, PageHeader, TextField } from '../../shared/components';
import './duo.css';

/** 2-player lobby: start a match and share the code, or type a friend's code. */
export default function DuoPage() {
  const { profile } = useAuth();
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!profile) return <EmptyState title="Sign in to play together" action={<Button to="/profile">Sign in</Button>}>Matches are between two students, each on their own phone.</EmptyState>;

  async function start() {
    setBusy(true);
    setError(null);
    try {
      navigate(`/duo/${(await createDuoMatch()).id}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not start a match.');
      setBusy(false);
    }
  }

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
      <PageHeader tone="rose" title="Play Together" description="Crumb Four with a friend on their own phone. Both of you earn points, and the winner earns more." />
      <Card className="duo-card">
        <h2>Start a match</h2>
        <p className="text-secondary text-small">You get a QR code. Your friend scans it with their camera and the match starts. There is a 6-digit code too, if scanning is not possible.</p>
        <Button disabled={busy} onClick={() => void start()}>Show my QR code</Button>
      </Card>
      <Card className="duo-card">
        <h2>Join a friend</h2>
        <TextField label="Their 6-digit code" inputMode="numeric" maxLength={6} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} />
        <Button disabled={busy || code.length !== 6} onClick={() => void join()}>Join</Button>
      </Card>
      {error && <p role="alert" className="text-error">{error}</p>}
      <Card className="duo-card">
        <h2>Practise on your own</h2>
        <p className="text-secondary text-small">Play Crumb Four against the computer. No points, just practice.</p>
        <Button variant="secondary" to="/duo/practice">Play the computer</Button>
      </Card>
      <p className="text-small text-secondary">Rules: you must be on different phones. You can play the same person as many times as you like, but only your first 3 matches a day with the same person earn points, so go and find more people to play with. Codes last 10 minutes.</p>
    </>
  );
}
