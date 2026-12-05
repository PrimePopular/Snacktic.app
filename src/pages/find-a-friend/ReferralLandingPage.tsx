import { useEffect, useState } from 'react';
import { useAuth } from '../../features/authentication';
import { claimReferral, getReferralInfo, rememberReferral, SCAN_MESSAGES } from '../../features/find-a-friend';
import { Button, Card, Loading, PageHeader } from '../../shared/components';

/** Where a scanned invite QR code lands. Remembers the invite so it survives sign-up and sign-in. */
export default function ReferralLandingPage({ code }: { code: string }) {
  const { status } = useAuth();
  const [name, setName] = useState<string | null | undefined>(undefined);
  const [done, setDone] = useState<string | null>(null);

  useEffect(() => {
    rememberReferral(code);
    let active = true;
    void getReferralInfo(code).then((info) => {
      if (!active) return;
      setName(info ? info.name : null);
      // A ticket lasts 3 hours, so signing up does not make the scan run out.
      if (info?.ticket) rememberReferral(info.ticket);
    });
    return () => {
      active = false;
    };
  }, [code]);

  // Already signed in (an existing student): credit the inviter right away.
  useEffect(() => {
    if (status !== 'signed-in') return;
    void claimReferral(code)
      .then((r) => {
        setDone(r.result === 'rewarded' ? `Done! ${r.name ?? 'Your friend'} has earned Friend Points. Welcome to Snacktic!` : SCAN_MESSAGES[r.result] ?? 'Welcome to Snacktic!');
      })
      .catch(() => setDone('Welcome to Snacktic!'));
  }, [status, code]);

  if (status === 'loading' || name === undefined) return <Loading label="Opening your invite" />;

  return (
    <>
      <PageHeader tone="rose" title="Welcome to Snacktic" description="Good snacks, good moments." />
      <Card tone="warm">
        {name && <h2>{name} found you on Snacktic!</h2>}
        {status === 'signed-in' ? (
          <>
            <p>{done ?? 'One moment…'}</p>
            <Button to="/">Go to Home</Button>
          </>
        ) : (
          <>
            <p>Create an account or sign in to finish. It only takes a minute, and {name ?? 'your friend'} earns Friend Points when you do.</p>
            <Button to="/profile">Create an account or sign in</Button>
          </>
        )}
      </Card>
    </>
  );
}
