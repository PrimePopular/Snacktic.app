import { useEffect, useState } from 'react';
import { getMyInvite, inviteLink } from './inviteService';
import type { MyInvite } from './inviteService';

/** Profile: the student's own invite link. Kept short on purpose. */
export function InviteCard() {
  const [invite, setInvite] = useState<MyInvite | null>(null);
  const [note, setNote] = useState('');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    void getMyInvite().then(setInvite).catch(() => setInvite(null));
  }, []);

  if (!invite || !invite.enabled) return null;

  async function share() {
    if (!invite) return;
    setNote('');
    const link = await inviteLink(invite.code);
    try {
      if (typeof navigator.share === 'function') {
        await navigator.share({ title: 'Snacktic', text: 'Good snacks, good moments. Join me on Snacktic!', url: link });
      } else {
        await navigator.clipboard.writeText(link);
        setCopied(true);
        window.setTimeout(() => setCopied(false), 1800);
      }
    } catch (error) {
      if (!(error instanceof DOMException && error.name === 'AbortError')) setNote('Could not share. Try again.');
    }
  }

  return (
    <div className="pf-row pf-row--invite">
      <span className="pf-ico" aria-hidden="true">
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><circle cx="9" cy="8" r="3.5" /><path d="M2.500 20c.5-4 3.200-6 6.500-6s6 2 6.500 6M17 5v6M14 8h6" /></svg>
      </span>
      <span className="pf-row__t">
        <strong>Invite friends</strong>
        <small>{invite.joined === 1 ? '1 friend joined' : `${invite.joined} friends joined`}</small>
        {note && <small role="status">{note}</small>}
      </span>
      <button type="button" className={`pf-mini${copied ? ' pf-mini--ok' : ''}`} onClick={() => void share()}>{copied ? '✓ Copied' : 'Share link'}</button>
    </div>
  );
}
