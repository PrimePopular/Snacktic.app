import { useCallback, useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { deleteCommunityLink, listAllCommunityLinks, saveCommunityLink } from '../../features/community';
import type { CommunityLink } from '../../features/community';
import { Button, Card, CheckboxField, EmptyState, Loading, TextField } from '../../shared/components';

type LoadState = { kind: 'loading' } | { kind: 'error'; message: string } | { kind: 'ready'; items: CommunityLink[] };
interface FormState { name: string; url: string; note: string; sort: string; active: boolean }
const empty: FormState = { name: '', url: '', note: '', sort: '0', active: true };

/** Community links shown on the About page. Add, change, hide or remove them here; no update needed. */
export function CommunityAdminPage() {
  const [state, setState] = useState<LoadState>({ kind: 'loading' });
  const [form, setForm] = useState<FormState>(empty);
  const [editing, setEditing] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);

  const load = useCallback(async () => {
    try {
      setState({ kind: 'ready', items: await listAllCommunityLinks() });
    } catch (error) {
      setState({ kind: 'error', message: error instanceof Error ? error.message : 'Something went wrong.' });
    }
  }, []);
  useEffect(() => { void load(); }, [load]);

  async function run(action: () => Promise<void>, success: string) {
    setBusy(true);
    setMessage(null);
    try {
      await action();
      await load();
      setMessage({ kind: 'ok', text: success });
    } catch (error) {
      setMessage({ kind: 'error', text: error instanceof Error ? error.message : 'Something went wrong.' });
    }
    setBusy(false);
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    void run(async () => {
      await saveCommunityLink(editing, { name: form.name, url: form.url, note: form.note, sort: Number(form.sort) || 0, active: form.active });
      setForm(empty);
      setEditing(null);
    }, editing ? 'Saved.' : 'Added.');
  }

  function edit(item: CommunityLink) {
    setEditing(item.id);
    setForm({ name: item.name, url: item.url, note: item.note, sort: String(item.sort), active: item.active });
  }

  if (state.kind === 'loading') return <Loading label="Loading community links" />;
  if (state.kind === 'error') return <EmptyState title="We couldn't load the links">{state.message} If this is new, run supabase/052_community_links_refund_reason.sql first.</EmptyState>;

  return (
    <div className="admin-page">
      <Card>
        <form className="auth-form" onSubmit={submit}>
          <h2>{editing ? 'Change this link' : 'Add a community link'}</h2>
          <TextField label="Name" value={form.name} maxLength={60} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="WhatsApp community" />
          <TextField label="Web address (starts with https://)" value={form.url} maxLength={300} onChange={(e) => setForm({ ...form, url: e.target.value })} placeholder="https://chat.whatsapp.com/..." />
          <TextField label="Short note (optional)" value={form.note} maxLength={160} onChange={(e) => setForm({ ...form, note: e.target.value })} placeholder="Chat with other students" />
          <TextField label="Order (smallest first)" type="number" value={form.sort} onChange={(e) => setForm({ ...form, sort: e.target.value })} />
          <CheckboxField checked={form.active} onChange={(e) => setForm({ ...form, active: e.target.checked })}>Show on the About page</CheckboxField>
          {message && <p className={message.kind === 'ok' ? 'form-notice' : 'form-error'} role="status">{message.text}</p>}
          <div className="ann__actions">
            <Button type="submit" disabled={busy}>{editing ? 'Save' : 'Add link'}</Button>
            {editing && <Button variant="secondary" onClick={() => { setEditing(null); setForm(empty); }}>Cancel</Button>}
          </div>
        </form>
      </Card>

      {state.items.length === 0 ? (
        <EmptyState title="No links yet">The Community section stays hidden on the About page until you add one.</EmptyState>
      ) : (
        <ul className="team__list">
          {state.items.map((item) => (
            <li key={item.id} className="team__member">
              <div>
                <strong>{item.name}</strong> {!item.active && <span className="text-secondary">(hidden)</span>}
                <div className="text-small text-secondary">{item.url}</div>
              </div>
              <div className="ann__actions">
                <Button variant="secondary" disabled={busy} onClick={() => edit(item)}>Change</Button>
                <Button variant="ghost" disabled={busy} onClick={() => { if (window.confirm(`Remove "${item.name}"?`)) void run(() => deleteCommunityLink(item.id), 'Removed.'); }}>Remove</Button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
