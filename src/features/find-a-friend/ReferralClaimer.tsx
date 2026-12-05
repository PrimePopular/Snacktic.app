import { useEffect } from 'react';
import { useAuth } from '../authentication';
import { claimReferral } from './findFriendService';
import { clearReferral, pendingReferral } from './referral';

/**
 * Invisible. When someone who opened an invite link is signed in, the person whose pass was scanned earns Friend Points. This runs after
 * sign-up and sign-in, so the invite survives registration. Nothing happens twice: the database counts each person once.
 */
export function ReferralClaimer() {
  const { status } = useAuth();

  useEffect(() => {
    if (status !== 'signed-in') return;
    const code = pendingReferral();
    if (!code) return;
    void claimReferral(code)
      .then((r) => {
        // A slow-down means "try again in a moment", so the invite is kept.
        if (r.result !== 'slow_down') clearReferral();
      })
      .catch((error: unknown) => console.error('[referral] claim', error)); // keep it and try again next time
  }, [status]);

  return null;
}
