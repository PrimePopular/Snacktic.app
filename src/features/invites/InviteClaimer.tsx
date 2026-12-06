import { useEffect } from 'react';
import { useAuth } from '../authentication';
import { claimInvite, clearInvite, pendingInvite } from './inviteService';

/** Invisible. After sign-up or sign-in, credits whoever shared the link the person opened. The database counts each person once. */
export function InviteClaimer() {
  const { status } = useAuth();

  useEffect(() => {
    if (status !== 'signed-in') return;
    const code = pendingInvite();
    if (!code) return;
    void claimInvite(code)
      .then((result) => {
        if (result !== 'slow_down') clearInvite();   // a slow-down means "try again in a moment"
      })
      .catch((error: unknown) => console.error('[invites] claim', error));   // keep it and try again next time
  }, [status]);

  return null;
}
