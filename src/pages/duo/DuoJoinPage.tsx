import { useEffect, useRef, useState } from 'react';
import { navigate } from '../../core/router';
import { useAuth } from '../../features/authentication';
import { joinDuoMatch } from '../../features/duo';
import { Button, Card, EmptyState, Loading } from '../../shared/components';
import './duo.css';

/** Opened by scanning a friend's QR code: joins their match straight away. */
export default function DuoJoinPage({ code }: { code: string }) {
  const { profile } = useAuth();
  const [error, setError] = useState<string | null>(null);
  const tried = useRef(false);
  const signedIn = Boolean(profile);

  useEffect(() => {
    if (!signedIn || tried.current) return;
    tried.current = true;
    joinDuoMatch(code, 'qr')
      .then((m) => navigate(`/duo/${m.id}`))
      .catch((e: unknown) => setError(e instanceof Error ? e.message : 'Could not join that match.'));
  }, [signedIn, code]);

  if (!signedIn) return <EmptyState title="Sign in to join" action={<Button to="/profile">Sign in</Button>}>Sign in, then scan your friend's code again.</EmptyState>;
  if (error) return <Card className="duo-card"><p role="alert" className="text-error">{error}</p><Button to="/duo">Back to Play Together</Button></Card>;
  return <Loading label="Joining your friend's match" />;
}
