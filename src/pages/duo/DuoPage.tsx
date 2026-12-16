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
      <PageHeader tone="rose" title="Connect 4 with a friend" description="Two phones, one match. Both of you earn points, and the winner earns more." />
      <Card className="duo-card">
        <h2>Start a match</h2>
        <p className="text-secondary text-small">You get a 6-digit code. Show it to your friend, who types it on their own phone.</p>
        <Button disabled={busy} onClick={() => void start()}>Get my code</Button>
      </Card>
      <Card className="duo-card">
        <h2>Join a friend</h2>
        <TextField label="Their 6-digit code" inputMode="numeric" maxLength={6} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} />
        <Button disabled={busy || code.length !== 6} onClick={() => void join()}>Join</Button>
      </Card>
      {error && <p role="alert" className="text-error">{error}</p>}
      <p className="text-small text-secondary">Rules: you must be on different phones, and you can play the same person up to 3 times a day, so go and find more people to play with.</p>
    </>
  );
}
