import { useCallback, useEffect, useState } from 'react';
import {
  adminDeleteAnon, adminListAnon, adminSetAnonStatus, getAnonSettings, ownerAnonAnnounce, ownerAnonBoost, ownerAnonLinks, ownerSharedDevices, setAnonSetting,
} from '../../features/anonymous';
import type { AdminAnonPost, AnonLink, SharedDevice } from '../../features/anonymous';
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
  const [devices, setDevices] = useState<SharedDevice[]>([]);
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
        setDevices(await ownerSharedDevices());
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
  const shown = posts.filter((p) => !needle || p.body.toLowerCase().includes(needle) || (p.secretId ?? '').includes(needle) || (p.penName ?? '').toLowerCase().includes(needle) || (who.get(p.secretId ?? '') ?? '').toLowerCase().includes(needle));

  const realTotal = posts.reduce((n, p) => n + p.views, 0);
  const shownTotal = posts.reduce((n, p) => n + Math.max(p.shownViews, p.views), 0);
  const fakeTotal = shownTotal - realTotal;
  const fakePct = shownTotal > 0 ? Math.round((fakeTotal / shownTotal) * 100) : 0;

  return (
    <div className="admin-page">
      {note && <p className="form-notice" role="status">{note}</p>}

      {owner && (
        <Card>
          <h2>Real views vs boosted views</h2>
          <p><strong>{realTotal}</strong> real views (each student counted once per post) · <strong>{fakeTotal}</strong> added by boosts · <strong>{shownTotal}</strong> shown to students ({fakePct}% boosted).</p>
          <p className="text-small text-secondary">
            Posts are kept for 7 days, so this covers the posts you can see below. When the real number is growing by itself, you can stop boosting. To boost a post, scroll to it and tap "Boost views".
          </p>
        </Card>
      )}

      {owner && posts.length > 0 && (
        <BoostCard posts={posts} busy={busy} onBoost={(id, total, days) => void run(() => ownerAnonBoost(id, total, days), 'Boost saved. The number rises slowly by itself.')} />
      )}

      {owner && (
        <Card>
          <h2>Controls (owner)</h2>
          <p className="text-small text-secondary">Posting is open Friday 9pm to Sunday night (Lagos time). Posts vanish after 7 days. Every account has one secret ID for good; only you can see who it belongs to.</p>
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

      {owner && (
        <Card>
          <h2>Accounts on the same phone</h2>
          <p className="text-small text-secondary">A random code is kept on each phone and noted when someone signs in. It is a good hint, not proof: clearing the browser or using a private window makes a new code.</p>
          {devices.length === 0 ? (
            <p className="text-small">No phone has more than one account yet.</p>
          ) : (
            <ul className="team__list">
              {devices.map((d) => (
                <li key={d.code} className="team__member"><div><strong>{d.usernames.join(', ')}</strong><div className="text-small text-secondary">Phone {d.code} · last used {new Date(d.lastSeen).toLocaleString()}</div></div></li>
              ))}
            </ul>
          )}
        </Card>
      )}

      <h2>Posts ({posts.length})</h2>
      {owner && (
        <div className="ann__actions">
          <input className="field__input" type="search" placeholder="Paste a secret ID, or type a username, pen name or words" value={find} onChange={(e) => setFind(e.target.value)} aria-label="Find a post" />
          <Button variant="secondary" disabled={links.length === 0} onClick={() => download(`anonymous-links-${new Date().toISOString().slice(0, 10)}.csv`, ['secret_id,username,pen_name,last_post,posts', ...links.map((l) => [csv(l.secretId), csv(l.username), csv(l.penName ?? ''), csv(l.lastSeen), l.posts].join(','))].join('\n'))}>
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
              {p.penName ? `${p.penName} · ` : ''}{owner ? `${p.shownViews} shown (${p.views} real)` : `${p.views}`} views · {p.reports} reports · {p.status === 'hidden' ? 'HIDDEN' : 'live'} · {new Date(p.createdAt).toLocaleString()}
              {owner && p.secretId ? ` · secret ID ${p.secretId}${who.get(p.secretId) ? ` = ${who.get(p.secretId)}` : ' (no account found)'}` : ''}
            </p>
            {owner && (
              <div className="ann__actions">
                <Button variant="secondary" disabled={busy} onClick={() => {
                  const total = window.prompt(`Boost views for this post.\n\nHow many extra views should it slowly gain? (0 removes the boost. Now: ${p.boostTotal})`, String(p.boostTotal || 300));
                  if (total === null) return;
                  const days = window.prompt('Over how many days should they appear?', String(p.boostDays || 3));
                  if (days === null) return;
                  void run(() => ownerAnonBoost(p.id, Math.max(0, Math.round(Number(total) || 0)), Math.max(0.1, Number(days) || 3)), 'Boost saved. The number rises slowly by itself.');
                }}>
                  {p.boostTotal > 0 ? `Boosted +${p.boostTotal} over ${p.boostDays} days · change` : 'Boost views'}
                </Button>
              </div>
            )}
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

function BoostCard({ posts, busy, onBoost }: { posts: AdminAnonPost[]; busy: boolean; onBoost: (id: string, total: number, days: number) => void }) {
  const [id, setId] = useState(posts[0]?.id ?? '');
  const [total, setTotal] = useState('300');
  const [days, setDays] = useState('3');
  const chosen = posts.find((p) => p.id === id) ?? posts[0];
  return (
    <Card>
      <h2>Boost views</h2>
      <p className="text-small text-secondary">Pick a post, say how many extra views it should slowly gain and over how many days. Students see the bigger number; the real number stays visible only here. Use 0 to remove a boost.</p>
      <label className="field">
        <span className="field__label">Post</span>
        <select className="field__input" value={chosen?.id ?? ''} onChange={(e) => setId(e.target.value)}>
          {posts.map((p) => <option key={p.id} value={p.id}>{p.body.slice(0, 50)} · {p.views} real{p.boostTotal ? ` · +${p.boostTotal} boost` : ''}</option>)}
        </select>
      </label>
      <div className="ann__actions">
        <input className="field__input" type="number" min="0" inputMode="numeric" value={total} onChange={(e) => setTotal(e.target.value)} aria-label="Extra views" />
        <input className="field__input" type="number" min="0.1" step="0.5" inputMode="decimal" value={days} onChange={(e) => setDays(e.target.value)} aria-label="Over how many days" />
      </div>
      <p className="text-small text-secondary">extra views, over days</p>
      <Button disabled={busy || !chosen} onClick={() => chosen && onBoost(chosen.id, Math.max(0, Math.round(Number(total) || 0)), Math.max(0.1, Number(days) || 3))}>Apply boost</Button>
    </Card>
  );
}
