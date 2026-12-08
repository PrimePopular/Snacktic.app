import { useEffect, useState } from 'react';
import { Button, Card } from '../../shared/components';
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
    <Card>
      <h2>Invite friends</h2>
      <p className="text-secondary">{invite.joined} joined</p>
      <Button className={copied ? 'btn--ok' : ''} onClick={() => void share()}>{copied ? '✓ Link copied' : 'Share my link'}</Button>
      {note && <p role="status">{note}</p>}
    </Card>
  );
}
