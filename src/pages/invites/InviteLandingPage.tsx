import { useEffect, useState } from 'react';
import { useAuth } from '../../features/authentication';
import { getInviteName, rememberInvite } from '../../features/invites';
import { Button, Card, Loading, PageHeader } from '../../shared/components';

/** Where a shared invite link lands. Remembers the link so it survives sign-up; the credit happens once the person is signed in. */
export default function InviteLandingPage({ code }: { code: string }) {
  const { status } = useAuth();
  const [name, setName] = useState<string | null | undefined>(undefined);

  useEffect(() => {
    rememberInvite(code);
    let active = true;
    void getInviteName(code).then((n) => { if (active) setName(n); });
    return () => { active = false; };
  }, [code]);

  if (status === 'loading' || name === undefined) return <Loading label="Opening your invite" />;

  return (
    <>
      <PageHeader tone="rose" title="Welcome to Snacktic" description="Good snacks, good moments." />
      <Card tone="warm">
        {name && <h2>{name} invited you!</h2>}
        {status === 'signed-in' ? (
          <Button to="/">Go to Home</Button>
        ) : (
          <>
            <p>Create an account or sign in to join.</p>
            <Button to="/profile">Create an account or sign in</Button>
          </>
        )}
      </Card>
    </>
  );
}
