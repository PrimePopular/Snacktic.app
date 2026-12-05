import { useCallback, useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { ownerDeleteEvent, ownerFpFlags, ownerListAwards, ownerOverview, ownerPayPrizes, ownerReverseAward, ownerSetActive, ownerSetRules, ownerStartEvent, refreshLiveFindFriend } from '../../features/find-a-friend';
import type { AwardRow, FindFriendOverview, FpFlag } from '../../features/find-a-friend';
import { Button, Card, CheckboxField, EmptyState, Loading, SelectField, TextField } from '../../shared/components';

type LoadState = { kind: 'loading' } | { kind: 'error'; message: string } | { kind: 'ready'; events: FindFriendOverview[] };

interface FormState {
  name: string;
  first: string;
  second: string;
  third: string;
  endDate: string;
}

interface RulesForm {
  scanLimit: string;
  scannedBy: string;
  scope: 'lifetime' | 'challenge';
  flagFp: string;
  codeMinutes: string;
  soonHours: string;
  autoPay: boolean;
}

const emptyForm: FormState = { name: 'Find Your Friend', first: '0', second: '0', third: '0', endDate: '' };
const dateFormat = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short', year: 'numeric' });

function whole(value: string, max: number): number | null {
  const n = Number(value);
  return Number.isInteger(n) && n >= 0 && n <= max ? n : null;
}

/** Find Your Friend, owner only: start a challenge, set its rules, switch it on or off, pay the prizes, and take back a bad scan. */
export function FindFriendAdminPage() {
  const [state, setState] = useState<LoadState>({ kind: 'loading' });
  const [form, setForm] = useState<FormState>(emptyForm);
  const [showForm, setShowForm] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [rulesFor, setRulesFor] = useState<string | null>(null);
  const [rules, setRules] = useState<RulesForm | null>(null);
  const [auditFor, setAuditFor] = useState<string | null>(null);
  const [awards, setAwards] = useState<AwardRow[]>([]);
  const [flags, setFlags] = useState<FpFlag[]>([]);
  const [who, setWho] = useState('');
  const [reasons, setReasons] = useState<Record<string, string>>({});

  const load = useCallback(async () => {
    try {
      setState({ kind: 'ready', events: await ownerOverview() });
    } catch (err) {
      console.error('[admin] find a friend', err);
      setState({ kind: 'error', message: err instanceof Error ? err.message : 'Something went wrong.' });
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function run(action: () => Promise<string>) {
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      setMessage(await action());
      setShowForm(false);
      await load();
      refreshLiveFindFriend();
    } catch (err) {
      console.error('[admin] find a friend', err);
      setError(err instanceof Error ? err.message : 'Something went wrong.');
    }
    setBusy(false);
  }

  function handleStart(event: FormEvent) {
    event.preventDefault();
    const first = whole(form.first, 1000);
    const second = whole(form.second, 1000);
    const third = whole(form.third, 1000);
    if (first === null || second === null || third === null) return setError('Prizes must be whole numbers from 0 to 1000.');
    if (!form.endDate) return setError('Choose the last day of the event.');
    const endsAt = new Date(`${form.endDate}T23:59:59`);
    if (endsAt.getTime() <= Date.now()) return setError('The last day must be today or later.');
    const hasLive = state.kind === 'ready' && state.events.some((e) => e.live);
    if (hasLive && !window.confirm('A challenge is live right now. Starting a new one switches it off. Continue?')) return;
    void run(async () => {
      await ownerStartEvent({ name: form.name, prizeFirst: first, prizeSecond: second, prizeThird: third, endsAt: endsAt.toISOString() });
      return 'The challenge is live. Students will see the tag now.';
    });
  }

  function openRules(e: FindFriendOverview) {
    setError(null);
    setRulesFor(e.id);
    setRules({ scanLimit: String(e.scanLimit), scannedBy: String(e.scannedByLimit), scope: e.scannedByScope, flagFp: String(e.flagFp), codeMinutes: String(e.codeMinutes), soonHours: String(e.endingSoonHours), autoPay: e.autoPayPrizes });
  }

  function saveRules(event: FormEvent) {
    event.preventDefault();
    if (!rules || !rulesFor) return;
    const scanLimit = whole(rules.scanLimit, 10000);
    const scannedBy = whole(rules.scannedBy, 1000);
    const flagFp = whole(rules.flagFp, 1000000);
    const code = whole(rules.codeMinutes, 1440);
    const soon = whole(rules.soonHours, 720);
    if (!scanLimit || !scannedBy || !flagFp || !code || !soon) return setError('Every rule must be a whole number of 1 or more (code change up to 1440 minutes, notice up to 720 hours).');
    void run(async () => {
      await ownerSetRules(rulesFor, { scanLimit, scannedByLimit: scannedBy, scannedByScope: rules.scope, flagFp, codeMinutes: code, endingSoonHours: soon, autoPayPrizes: rules.autoPay });
      setRulesFor(null);
      return 'Rules saved.';
    });
  }

  async function openAudit(id: string, name: string) {
    setError(null);
    setAuditFor(id);
    try {
      const [a, f] = await Promise.all([ownerListAwards(id, name), ownerFpFlags(id)]);
      setAwards(a);
      setFlags(f);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong.');
    }
  }

  return (
    <section aria-labelledby="ff-admin-heading" className="ann">
      <div className="ann__head">
        <div>
          <h1 id="ff-admin-heading">Find Your Friend</h1>
          <p className="text-secondary">Start the challenge, set its rules, and watch for cheating. The person whose pass is scanned earns 1, 2 or 3 Friend Points (the odds are kept secret). Top 3 are paid in regular points when it ends.</p>
        </div>
        <Button onClick={() => { setError(null); setShowForm(true); }}>Start a challenge</Button>
      </div>

      {message && <p className="form-notice" role="status">{message}</p>}
      {error && <p className="form-error" role="alert">{error}</p>}

      {showForm && (
        <form className="ann__form" onSubmit={handleStart} noValidate>
          <TextField label="Event name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} maxLength={120} />
          <fieldset className="form-group">
            <legend>Top 3 prizes in regular points (optional)</legend>
            <TextField label="First place" type="number" inputMode="numeric" min={0} max={1000} value={form.first} onChange={(e) => setForm({ ...form, first: e.target.value })} />
            <TextField label="Second place" type="number" inputMode="numeric" min={0} max={1000} value={form.second} onChange={(e) => setForm({ ...form, second: e.target.value })} />
            <TextField label="Third place" type="number" inputMode="numeric" min={0} max={1000} value={form.third} onChange={(e) => setForm({ ...form, third: e.target.value })} hint="Paid in regular points, automatically when the challenge ends (you can switch that off under Rules). If a top 3 account was flagged, nothing is paid until you check it." />
          </fieldset>
          <TextField label="Last day" type="date" value={form.endDate} onChange={(e) => setForm({ ...form, endDate: e.target.value })} hint="The event stops at the end of this day." />
          <div className="ann__actions">
            <Button type="submit" disabled={busy}>{busy ? 'Starting…' : 'Start now'}</Button>
            <Button variant="secondary" disabled={busy} onClick={() => setShowForm(false)}>Cancel</Button>
          </div>
        </form>
      )}

      {state.kind === 'loading' && <Loading label="Loading challenges" />}
      {state.kind === 'error' && (
        <EmptyState title="We couldn't load challenges" action={<Button onClick={() => void load()}>Try again</Button>}>
          {state.message}. Make sure supabase/041_friend_points.sql has been run.
        </EmptyState>
      )}
      {state.kind === 'ready' && state.events.length === 0 && !showForm && (
        <EmptyState title="No challenges yet" action={<Button onClick={() => setShowForm(true)}>Start the first challenge</Button>}>
          When you start one, a tag appears on every screen of the app.
        </EmptyState>
      )}
      {state.kind === 'ready' && state.events.length > 0 && (
        <ul className="ann__list">
          {state.events.map((e) => {
            const ended = Date.parse(e.endsAt) <= Date.now();
            const hasPrizes = e.prizeFirst + e.prizeSecond + e.prizeThird > 0;
            return (
              <li key={e.id}>
                <Card as="article" className="ann__item">
                  <div className="ann__meta">
                    {e.live && <span className="badge">Live</span>}
                    {!e.live && e.active && ended && <span className="badge badge--minor">Ended</span>}
                    {!e.live && !e.active && <span className="badge badge--minor">Switched off</span>}
                  </div>
                  <h2>{e.name}</h2>
                  <p className="text-secondary text-small">
                    Until {dateFormat.format(new Date(e.endsAt))} · {e.players} joined · {e.scans} scans · {e.fpGiven} Friend Points given
                  </p>
                  <p className="text-secondary text-small">
                    Rules: {e.scanLimit} scans per person · each pass scanned by up to {e.scannedByLimit} people ({e.scannedByScope === 'lifetime' ? 'ever' : 'per challenge'}) · code changes every {e.codeMinutes} min · flag above {e.flagFp} FP · prizes {e.autoPayPrizes ? 'paid automatically' : 'paid by you'}
                  </p>
                  {hasPrizes && (
                    <p className="text-secondary text-small">
                      Prizes: {e.prizeFirst} / {e.prizeSecond} / {e.prizeThird} {e.prizesPaid ? '(paid)' : '(not paid yet)'}
                    </p>
                  )}
                  <div className="ann__actions">
                    {!ended && (
                      <Button variant="secondary" disabled={busy} onClick={() => void run(async () => { await ownerSetActive(e.id, !e.active); return e.active ? 'Switched off.' : 'Switched on.'; })}>
                        {e.active ? 'Switch off' : 'Switch on'}
                      </Button>
                    )}
                    <Button variant="secondary" disabled={busy} onClick={() => openRules(e)}>Rules</Button>
                    <Button variant="secondary" disabled={busy} onClick={() => void openAudit(e.id, '')}>Scans and flags</Button>
                    <Button
                      variant="ghost"
                      disabled={busy}
                      onClick={() => {
                        if (window.confirm(`Delete "${e.name}"? Its players and scans are removed too. This cannot be undone.`)) {
                          void run(async () => {
                            await ownerDeleteEvent(e.id);
                            return 'Deleted.';
                          });
                        }
                      }}
                    >
                      Delete
                    </Button>
                    {hasPrizes && !e.prizesPaid && (
                      <Button
                        variant="secondary"
                        disabled={busy}
                        onClick={() => {
                          if (window.confirm('Pay the prizes to the current top three, in regular points? This can only be done once.')) {
                            void run(async () => `Paid ${await ownerPayPrizes(e.id)} students.`);
                          }
                        }}
                      >
                        Pay prizes
                      </Button>
                    )}
                  </div>
                  {rulesFor === e.id && rules && (
                    <form className="ann__form" onSubmit={saveRules} noValidate>
                      <TextField label="Most people one person can scan in this challenge" type="number" inputMode="numeric" min={1} value={rules.scanLimit} onChange={(ev) => setRules({ ...rules, scanLimit: ev.target.value })} />
                      <TextField label="Most different people who can scan one person's pass" type="number" inputMode="numeric" min={1} value={rules.scannedBy} onChange={(ev) => setRules({ ...rules, scannedBy: ev.target.value })} hint="20 is a good start. It can go up to 50 if students ask." />
                      <SelectField label="That limit counts" value={rules.scope} onChange={(ev) => setRules({ ...rules, scope: ev.target.value === 'challenge' ? 'challenge' : 'lifetime' })}>
                        <option value="lifetime">Over every challenge, ever</option>
                        <option value="challenge">Fresh in each challenge</option>
                      </SelectField>
                      <TextField label="Flag anyone who earns more than this many FP" type="number" inputMode="numeric" min={1} value={rules.flagFp} onChange={(ev) => setRules({ ...rules, flagFp: ev.target.value })} />
                      <TextField label="QR code changes every (minutes)" type="number" inputMode="numeric" min={1} value={rules.codeMinutes} onChange={(ev) => setRules({ ...rules, codeMinutes: ev.target.value })} hint="30 is a good start. A scan is accepted for the current and the previous code." />
                      <TextField label="Show the Ending soon notice for the last (hours)" type="number" inputMode="numeric" min={1} value={rules.soonHours} onChange={(ev) => setRules({ ...rules, soonHours: ev.target.value })} />
                      <CheckboxField checked={rules.autoPay} onChange={(ev) => setRules({ ...rules, autoPay: ev.target.checked })}>Pay the top 3 automatically when the challenge ends</CheckboxField>
                      <div className="ann__actions">
                        <Button type="submit" disabled={busy}>Save rules</Button>
                        <Button variant="secondary" disabled={busy} onClick={() => setRulesFor(null)}>Cancel</Button>
                      </div>
                    </form>
                  )}
                  {auditFor === e.id && (
                    <div className="ann__form">
                      <h3>Flagged accounts (over {e.flagFp} FP)</h3>
                      {flags.length === 0 ? <p className="text-secondary text-small">None.</p> : (
                        <ul className="sec-list">{flags.map((f) => <li key={f.username} className="sec-item"><strong>{f.username}</strong> {f.fp} FP</li>)}</ul>
                      )}
                      <h3>Recent scans</h3>
                      <form className="ann__actions" onSubmit={(ev) => { ev.preventDefault(); void openAudit(e.id, who.trim()); }}>
                        <TextField label="Find by nickname (optional)" value={who} onChange={(ev) => setWho(ev.target.value)} />
                        <Button type="submit" variant="secondary">Search</Button>
                      </form>
                      <ul className="sec-list">
                        {awards.map((a) => (
                          <li key={a.id} className="sec-item sec-item--col">
                            <div>
                              <strong>{a.owner}</strong> earned {a.fp} FP from <strong>{a.scanner}</strong> <span className="text-secondary text-small">{new Date(a.at).toLocaleString()}</span>
                              {a.reversed && <em> (reversed)</em>}
                            </div>
                            {!a.reversed && a.fp > 0 && (
                              <div className="sec-reverse">
                                <TextField label="Reason" value={reasons[a.id] ?? ''} onChange={(ev) => setReasons({ ...reasons, [a.id]: ev.target.value })} />
                                <Button
                                  variant="secondary"
                                  disabled={busy || (reasons[a.id] ?? '').trim().length < 3}
                                  onClick={() => { if (window.confirm(`Take back ${a.fp} FP from ${a.owner}? This is recorded with your name.`)) void run(async () => { await ownerReverseAward(a.id, reasons[a.id].trim()); await openAudit(e.id, who.trim()); return 'Reversed.'; }); }}
                                >
                                  Reverse
                                </Button>
                              </div>
                            )}
                          </li>
                        ))}
                      </ul>
                      <Button variant="secondary" onClick={() => setAuditFor(null)}>Close</Button>
                    </div>
                  )}
                </Card>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
