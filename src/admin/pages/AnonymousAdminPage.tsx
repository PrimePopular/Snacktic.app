import { useCallback, useEffect, useState } from 'react';
import {
  adminDeleteAnon, adminListAnon, adminSetAnonStatus, getAnonSettings, ownerAnonAnnounce, ownerAnonLinks, setAnonSetting,
} from '../../features/anonymous';
import type { AdminAnonPost, AnonLink } from '../../features/anonymous';
import { Button, Card, EmptyState, Loading } from '../../shared/components';

function download(name: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: 'text/csv' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  URL.revokeObjectURL(url);
}
const csv = (v: string | number) => `"${String(v).replace(/"/g, '""')}"`;

/**
 * Anonymous nights. Every admin can remove or hide posts. Only the OWNER sees secret IDs, the lookup of who is behind them
 * (kept 3 days after someone's last post), the download, the switches and the Friday notification.
 */
export function AnonymousAdminPage({ owner }: { owner: boolean }) {
  const [posts, setPosts] = useState<AdminAnonPost[] | null>(null);
  const [links, setLinks] = useState<AnonLink[]>([]);
  const [settings, setSettings] = useState({ enabled: true, forceOpen: false });
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [find, setFind] = useState('');

  const load = useCallback(async () => {
    try {
      setPosts(await adminListAnon());
      if (owner) {
        setLinks(await ownerAnonLinks());
        setSettings(await getAnonSettings());
      }
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Something went wrong.');
    }
  }, [owner]);
  useEffect(() => { void load(); }, [load]);

  async function run(action: () => Promise<unknown>, ok: string) {
    setBusy(true);
    try {
      await action();
      setNote(ok);
      await load();
    } catch (e) {
      setNote(e instanceof Error ? e.message : 'Something went wrong.');
    }
    setBusy(false);
  }

  if (error) return <EmptyState title="We couldn't load anonymous nights">{error} If this is new, run supabase/054_anonymous_nights.sql first.</EmptyState>;
  if (posts === null) return <Loading label="Loading anonymous nights" />;

  const who = new Map<string, string>(links.map((l): [string, string] => [l.secretId, l.username]));
  const needle = find.trim().toLowerCase();
  const shown = posts.filter((p) => !needle || p.body.toLowerCase().includes(needle) || (p.secretId ?? '').includes(needle) || (who.get(p.secretId ?? '') ?? '').toLowerCase().includes(needle));

  return (
    <div className="admin-page">
      {note && <p className="form-notice" role="status">{note}</p>}

      {owner && (
        <Card>
          <h2>Controls (owner)</h2>
          <p className="text-small text-secondary">Posting is open Friday 9pm to Sunday night (Lagos time). Posts vanish after 7 days. A secret ID is forgotten 3 days after the person last posted.</p>
          <div className="ann__actions">
            <Button variant="secondary" disabled={busy} onClick={() => void run(async () => { await setAnonSetting('anon_enabled', !settings.enabled); }, settings.enabled ? 'Anonymous nights turned off.' : 'Anonymous nights turned on.')}>
              {settings.enabled ? 'Turn feed off' : 'Turn feed on'}
            </Button>
            <Button variant="secondary" disabled={busy} onClick={() => void run(async () => { await setAnonSetting('anon_force_open', !settings.forceOpen); }, settings.forceOpen ? 'Back to the normal schedule.' : 'Posting is open now, until you switch this off.')}>
              {settings.forceOpen ? 'Stop forcing it open' : 'Open posting now (test)'}
            </Button>
            <Button disabled={busy} onClick={() => { if (window.confirm('Send "It is anonymous night" to every student now?')) void run(async () => { const n = await ownerAnonAnnounce(); setNote(`Sent to ${n} students.`); }, ''); }}>
              Notify everyone
            </Button>
          </div>
        </Card>
      )}

      <h2>Posts ({posts.length})</h2>
      {owner && (
        <div className="ann__actions">
          <input className="field__input" type="search" placeholder="Find by secret ID, name or words" value={find} onChange={(e) => setFind(e.target.value)} aria-label="Find a post" />
          <Button variant="secondary" disabled={links.length === 0} onClick={() => download(`anonymous-links-${new Date().toISOString().slice(0, 10)}.csv`, ['secret_id,username,last_post,posts', ...links.map((l) => [csv(l.secretId), csv(l.username), csv(l.lastSeen), l.posts].join(','))].join('\n'))}>
            Download who is behind each secret ID ({links.length})
          </Button>
        </div>
      )}
      {shown.length === 0 ? (
        <EmptyState title="No posts">Posts show here, reported ones first.</EmptyState>
      ) : (
        shown.map((p) => (
          <Card key={p.id}>
            <p style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{p.body}</p>
            <p className="text-small text-secondary">
              {p.views} views · {p.reports} reports · {p.status === 'hidden' ? 'HIDDEN' : 'live'} · {new Date(p.createdAt).toLocaleString()}
              {owner && p.secretId ? ` · secret ID ${p.secretId}${who.get(p.secretId) ? ` = ${who.get(p.secretId)}` : ' (link expired)'}` : ''}
            </p>
            <div className="ann__actions">
              {p.status === 'hidden'
                ? <Button variant="secondary" disabled={busy} onClick={() => void run(() => adminSetAnonStatus(p.id, 'live'), 'Showing again.')}>Show again</Button>
                : <Button variant="secondary" disabled={busy} onClick={() => void run(() => adminSetAnonStatus(p.id, 'hidden'), 'Hidden.')}>Hide</Button>}
              <Button variant="ghost" disabled={busy} onClick={() => { if (window.confirm('Delete this post for good?')) void run(() => adminDeleteAnon(p.id), 'Deleted.'); }}>Delete</Button>
            </div>
          </Card>
        ))
      )}
    </div>
  );
}
