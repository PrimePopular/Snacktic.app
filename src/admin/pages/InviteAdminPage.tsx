import { useCallback, useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { ownerGetInvites, ownerSetInvites } from '../../features/invites';
import type { InviteOverview } from '../../features/invites';
import { Button, CheckboxField, Loading, TextField } from '../../shared/components';

/** Owner only: the regular invite link. The person who shared it earns Crumb Points when a brand-new person joins. */
export function InviteAdminPage() {
  const [data, setData] = useState<InviteOverview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try { setData(await ownerGetInvites()); } catch (err) { setError(err instanceof Error ? err.message : 'Something went wrong.'); }
  }, []);
  useEffect(() => { void load(); }, [load]);

  async function save(event: FormEvent) {
    event.preventDefault();
    if (!data) return;
    const s = data.settings;
    if (![1, 2, 3].includes(s.points)) return setError('Points per joiner must be 1, 2 or 3.');
    if (!Number.isInteger(s.cap) || s.cap < 1) return setError('The joiner limit must be a whole number, 1 or more.');
    if (!Number.isInteger(s.days) || s.days < 1 || s.days > 30) return setError('New account days must be from 1 to 30.');
    setError(null);
    setMessage(null);
    setBusy(true);
    try {
      await ownerSetInvites(s);
      setMessage('Saved.');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong.');
    }
    setBusy(false);
  }

  if (!data) return error ? <p className="form-error" role="alert">{error}</p> : <Loading label="Loading invites" />;
  const set = (patch: Partial<InviteOverview['settings']>) => setData({ ...data, settings: { ...data.settings, ...patch } });

  return (
    <div className="sec">
      <h2>Invite link</h2>
      <p className="text-secondary">Joined through a link: {data.joined} · points paid: {data.pointsPaid}</p>
      {error && <p className="form-error" role="alert">{error}</p>}
      {message && <p className="form-notice" role="status">{message}</p>}
      <form className="ann__form" onSubmit={(e) => void save(e)} noValidate>
        <CheckboxField checked={data.settings.enabled} onChange={(e) => set({ enabled: e.target.checked })}>Invite link is on</CheckboxField>
        <TextField label="Points the inviter earns per joiner (1 to 3)" type="number" inputMode="numeric" min={1} max={3} value={String(data.settings.points)} onChange={(e) => set({ points: Number(e.target.value) })} />
        <TextField label="Most joiners per inviter" type="number" inputMode="numeric" min={1} value={String(data.settings.cap)} onChange={(e) => set({ cap: Number(e.target.value) })} />
        <TextField label="A joiner's account must be no older than (days)" type="number" inputMode="numeric" min={1} max={30} value={String(data.settings.days)} onChange={(e) => set({ days: Number(e.target.value) })} />
        <Button type="submit" disabled={busy}>Save</Button>
      </form>
      <h3>Top inviters</h3>
      {data.top.length === 0 && <p className="text-secondary">None yet.</p>}
      <ul className="sec-list">
        {data.top.map((t) => (<li key={t.name} className="sec-item">{t.name}: {t.joined}</li>))}
      </ul>
    </div>
  );
}
