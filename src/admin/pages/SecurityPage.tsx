import { useCallback, useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import {
  addTrustedNetwork,
  checkMyNetwork,
  findTransactions,
  getSecuritySettings,
  liftIpFlag,
  listIpFlags,
  listSecurityEvents,
  listTrustedNetworks,
  removeTrustedNetwork,
  reverseTransaction,
  saveSecuritySettings,
} from '../../features/security';
import type { IpFlag, LedgerRow, SecurityEvent, SecuritySettings, TrustedNetwork } from '../../features/security';
import { Button, CheckboxField, Loading, SelectField, TextField } from '../../shared/components';

const stamp = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
const when = (iso: string) => (iso ? stamp.format(new Date(iso)) : '');
const whole = (v: string, min: number, max: number) => /^\d+$/.test(v) && Number(v) >= min && Number(v) <= max;

const EVENT_NAMES: Record<string, string> = {
  ip_flagged: 'Network flagged',
  ip_lifted: 'Flag lifted',
  reversal: 'Points reversed',
  manual_adjustment: 'Manual points change',
  settings_changed: 'Security settings changed',
  trusted_network_added: 'Trusted network added',
  trusted_network_removed: 'Trusted network removed',
};

function describe(e: SecurityEvent): string {
  const d = e.detail;
  switch (e.kind) {
    case 'ip_flagged':
      return `${String(d.hits ?? '?')} actions in ${String(d.window_minutes ?? '?')} minutes (last one: ${String(d.last_action ?? '?')})`;
    case 'reversal':
      return `${String(d.amount ?? '')} points, was ${String(d.original_kind ?? '')}. Reason: ${String(d.reason ?? '')}`;
    case 'manual_adjustment':
      return `${String(d.amount ?? '')} points. Reason: ${String(d.reason ?? '')}`;
    case 'ip_lifted':
    case 'trusted_network_added':
    case 'trusted_network_removed':
      return `Network ${String(d.network ?? '')}${d.note ? ` (${String(d.note)})` : ''}`;
    default:
      return '';
  }
}

/** Security, owner only: flagged networks (with a lift button), the security log, the limits, trusted networks, and reversals. */
export function SecurityPage() {
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const [flags, setFlags] = useState<IpFlag[]>([]);
  const [trusted, setTrusted] = useState<TrustedNetwork[]>([]);
  const [settings, setSettings] = useState<SecuritySettings | null>(null);
  const [fields, setFields] = useState({ window: '10', threshold: '300', days: '2', gap: '20' });
  const [enabled, setEnabled] = useState(true);

  const [events, setEvents] = useState<SecurityEvent[]>([]);
  const [eventKind, setEventKind] = useState('');
  const [eventOffset, setEventOffset] = useState(0);

  const [newNet, setNewNet] = useState('');
  const [newNote, setNewNote] = useState('');
  const [mine, setMine] = useState<string | null>(null);

  const [who, setWho] = useState('');
  const [rows, setRows] = useState<LedgerRow[] | null>(null);
  const [reasons, setReasons] = useState<Record<string, string>>({});

  const loadEvents = useCallback(async (kind: string, offset: number) => {
    setEvents(await listSecurityEvents(kind, offset));
  }, []);

  const loadAll = useCallback(async () => {
    const [f, t, s] = await Promise.all([listIpFlags(), listTrustedNetworks(), getSecuritySettings()]);
    setFlags(f);
    setTrusted(t);
    setSettings(s);
    setEnabled(s.enabled);
    setFields({ window: String(s.windowMinutes), threshold: String(s.threshold), days: String(s.restrictionDays), gap: String(s.slowGapSeconds) });
  }, []);

  useEffect(() => {
    void Promise.all([loadAll(), loadEvents('', 0)])
      .catch((err: unknown) => {
        console.error('[admin] security', err);
        setError('Could not load this page. Make sure supabase/040_security_foundation.sql has been run.');
      })
      .finally(() => setLoaded(true));
  }, [loadAll, loadEvents]);

  async function run(action: () => Promise<void>, done: string) {
    setError(null);
    setMessage(null);
    setBusy(true);
    try {
      await action();
      setMessage(done);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong.');
    }
    setBusy(false);
  }

  async function saveLimits(event: FormEvent) {
    event.preventDefault();
    if (!whole(fields.window, 1, 1440) || !whole(fields.threshold, 10, 100000) || !whole(fields.days, 1, 14) || !whole(fields.gap, 1, 3600)) {
      setError('Check the numbers: window 1 to 1440 minutes, limit 10 to 100000, days 1 to 14, wait 1 to 3600 seconds.');
      return;
    }
    await run(async () => {
      await saveSecuritySettings({ enabled, windowMinutes: Number(fields.window), threshold: Number(fields.threshold), restrictionDays: Number(fields.days), slowGapSeconds: Number(fields.gap) });
      await loadAll();
      await loadEvents(eventKind, 0);
      setEventOffset(0);
    }, 'Saved.');
  }

  async function search(event: FormEvent) {
    event.preventDefault();
    if (!who.trim()) return;
    await run(async () => setRows(await findTransactions(who.trim())), 'Showing the latest 40 transactions.');
  }

  if (!loaded) return <Loading label="Loading" />;

  const active = flags.filter((f) => f.active);
  const past = flags.filter((f) => !f.active);

  return (
    <section aria-labelledby="sec-heading" className="ann">
      <h1 id="sec-heading">Security</h1>
      <p className="text-secondary">
        Networks that do far too many point actions are flagged and slowed down for a few days. Nobody is banned, and one tap lifts a flag. Everything here is written to a log that nobody can edit.
      </p>
      {error && <p className="form-error" role="alert">{error}</p>}
      {message && <p className="form-notice" role="status">{message}</p>}

      <h2>Flagged networks</h2>
      {active.length === 0 && <p className="text-secondary">Nothing is flagged right now.</p>}
      <ul className="sec-list">
        {active.map((f) => (
          <li key={f.id} className="sec-item">
            <div>
              <strong>{f.network}</strong>
              <div className="text-secondary text-sm">
                {f.hits} actions when flagged on {when(f.createdAt)}. Slowed until {when(f.expiresAt)}.
              </div>
            </div>
            <Button variant="secondary" disabled={busy} onClick={() => void run(async () => { await liftIpFlag(f.id); await loadAll(); await loadEvents(eventKind, eventOffset); }, 'Flag lifted.')}>
              Lift
            </Button>
          </li>
        ))}
      </ul>
      {past.length > 0 && (
        <details>
          <summary>Earlier flags ({past.length})</summary>
          <ul className="sec-list">
            {past.map((f) => (
              <li key={f.id} className="sec-item text-sm">
                {f.network}, flagged {when(f.createdAt)}{f.liftedAt ? `, lifted ${when(f.liftedAt)}${f.liftedBy ? ` by ${f.liftedBy}` : ''}` : ', ran out'}
              </li>
            ))}
          </ul>
        </details>
      )}

      <h2>Limits</h2>
      {settings && (
        <form className="ann__form" onSubmit={(e) => void saveLimits(e)} noValidate>
          <CheckboxField checked={enabled} onChange={(e) => setEnabled(e.target.checked)}>
            Slow down networks that do too many point actions
          </CheckboxField>
          <TextField label="Flag a network after this many actions" type="number" inputMode="numeric" min={10} value={fields.threshold} onChange={(e) => setFields({ ...fields, threshold: e.target.value })} hint="Many students can share one Wi-Fi, so keep this high. Only gifts, invites, treasure codes and bug reports count." />
          <TextField label="...inside this many minutes" type="number" inputMode="numeric" min={1} value={fields.window} onChange={(e) => setFields({ ...fields, window: e.target.value })} />
          <TextField label="A flagged network is slowed for (days)" type="number" inputMode="numeric" min={1} max={14} value={fields.days} onChange={(e) => setFields({ ...fields, days: e.target.value })} />
          <TextField label="While slowed, one action every (seconds)" type="number" inputMode="numeric" min={1} value={fields.gap} onChange={(e) => setFields({ ...fields, gap: e.target.value })} />
          <div className="ann__actions">
            <Button type="submit" disabled={busy}>Save</Button>
          </div>
        </form>
      )}

      <h2>Trusted networks (never slowed)</h2>
      <p className="text-secondary">Add the campus Wi-Fi here once you know its address. Tap "Check my network" while on that Wi-Fi to see it.</p>
      <ul className="sec-list">
        {trusted.map((t) => (
          <li key={t.network} className="sec-item">
            <span>
              <strong>{t.network}</strong> {t.note}
            </span>
            <Button variant="secondary" disabled={busy} onClick={() => void run(async () => { await removeTrustedNetwork(t.network); await loadAll(); }, 'Removed.')}>
              Remove
            </Button>
          </li>
        ))}
      </ul>
      <form className="ann__form" onSubmit={(e) => { e.preventDefault(); void run(async () => { await addTrustedNetwork(newNet, newNote); setNewNet(''); setNewNote(''); await loadAll(); await loadEvents(eventKind, 0); setEventOffset(0); }, 'Added.'); }}>
        <TextField label="Network address" value={newNet} onChange={(e) => setNewNet(e.target.value)} />
        <TextField label="Note (for example: Campus Wi-Fi)" value={newNote} onChange={(e) => setNewNote(e.target.value)} />
        <div className="ann__actions">
          <Button type="submit" disabled={busy || !newNet.trim()}>Add</Button>
          <Button variant="secondary" disabled={busy} onClick={() => void run(async () => { const r = await checkMyNetwork(); setMine(`${r.network} (${r.headers})`); setNewNet(r.network === 'not found' ? '' : r.network); }, 'Checked.')}>
            Check my network
          </Button>
        </div>
        {mine && <p className="text-secondary text-sm">This device appears as: {mine}</p>}
      </form>

      <h2>Find a transaction and reverse it</h2>
      <p className="text-secondary">The original stays in the history. A new line takes the points back, with your reason and name. A balance can go below zero, which blocks spending until it is positive again.</p>
      <form className="ann__form" onSubmit={(e) => void search(e)}>
        <TextField label="Nickname" value={who} onChange={(e) => setWho(e.target.value)} />
        <div className="ann__actions">
          <Button type="submit" disabled={busy || !who.trim()}>Show transactions</Button>
        </div>
      </form>
      {rows && rows.length === 0 && <p className="text-secondary">No transactions found for that nickname.</p>}
      <ul className="sec-list">
        {(rows ?? []).map((r) => {
          const locked = r.reversed || r.kind === 'reversal' || r.kind === 'redemption';
          return (
            <li key={r.id} className="sec-item sec-item--col">
              <div>
                <strong>{r.amount > 0 ? `+${r.amount}` : r.amount}</strong> {r.kind.replace(/_/g, ' ')} <span className="text-secondary text-sm">{when(r.createdAt)} {r.note}</span>
                {r.reversed && <em> (reversed)</em>}
              </div>
              {!locked && (
                <div className="sec-reverse">
                  <TextField label="Reason" value={reasons[r.id] ?? ''} onChange={(e) => setReasons({ ...reasons, [r.id]: e.target.value })} />
                  <Button
                    variant="secondary"
                    disabled={busy || (reasons[r.id] ?? '').trim().length < 3}
                    onClick={() => {
                      if (!window.confirm(`Reverse ${r.amount} points? This is recorded with your name.`)) return;
                      void run(async () => { await reverseTransaction(r.id, reasons[r.id].trim()); setRows(await findTransactions(who.trim())); await loadEvents(eventKind, 0); setEventOffset(0); }, 'Reversed.');
                    }}
                  >
                    Reverse
                  </Button>
                </div>
              )}
            </li>
          );
        })}
      </ul>

      <h2>Security log</h2>
      <SelectField label="Show" value={eventKind} onChange={(e) => { setEventKind(e.target.value); setEventOffset(0); void loadEvents(e.target.value, 0).catch(() => setError('Could not load the log.')); }}>
        <option value="">Everything</option>
        {Object.entries(EVENT_NAMES).map(([k, label]) => (
          <option key={k} value={k}>{label}</option>
        ))}
      </SelectField>
      {events.length === 0 && <p className="text-secondary">Nothing logged yet.</p>}
      <ul className="sec-list">
        {events.map((e) => (
          <li key={e.id} className={`sec-item sec-item--col sec-sev--${e.severity}`}>
            <div>
              <strong>{EVENT_NAMES[e.kind] ?? e.kind}</strong> <span className="text-secondary text-sm">{when(e.createdAt)}{e.username ? ` · ${e.username}` : ''}{e.network ? ` · ${e.network}` : ''}</span>
            </div>
            <div className="text-sm">{describe(e)}</div>
          </li>
        ))}
      </ul>
      <div className="ann__actions">
        <Button variant="secondary" disabled={busy || eventOffset === 0} onClick={() => { const o = Math.max(0, eventOffset - 30); setEventOffset(o); void loadEvents(eventKind, o).catch(() => setError('Could not load the log.')); }}>Newer</Button>
        <Button variant="secondary" disabled={busy || events.length < 30} onClick={() => { const o = eventOffset + 30; setEventOffset(o); void loadEvents(eventKind, o).catch(() => setError('Could not load the log.')); }}>Older</Button>
      </div>
    </section>
  );
}
