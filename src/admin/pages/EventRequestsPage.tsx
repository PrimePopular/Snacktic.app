import { useCallback, useEffect, useState } from 'react';
import { listAllSubmissions, listCategories, reviewSubmission } from '../../features/events';
import type { EventCategory, EventSubmission } from '../../features/events';
import { pictureUrl } from '../../services/pictures';
import { Button, Card, EmptyState, Loading, SelectField, TextField } from '../../shared/components';

/** Events sent in by students. Approve to publish on Discover, or reject with a reason the student will see. */
export function EventRequestsPage() {
  const [items, setItems] = useState<EventSubmission[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [categories, setCategories] = useState<EventCategory[]>([]);
  // What the admin has chosen for each waiting event before approving (type and points).
  const [picks, setPicks] = useState<Record<string, { category: string; points: string }>>({});

  const load = useCallback(async () => {
    try {
      setItems(await listAllSubmissions());
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Something went wrong.');
    }
  }, []);
  useEffect(() => {
    void load();
    void listCategories('event').then((c) => setCategories(c.filter((x) => x.active))).catch(() => undefined);
  }, [load]);

  async function review(item: EventSubmission, approve: boolean) {
    let reason: string | undefined;
    const pick = picks[item.id];
    const points = Math.max(0, Math.min(50, Number(pick?.points ?? 0) || 0));
    const categoryId = pick?.category ? Number(pick.category) : item.categoryId;
    if (!approve) {
      const answer = window.prompt(`Reject "${item.name}"?\n\nWhy? The student will see this (you can leave it empty).`, '');
      if (answer === null) return;
      reason = answer;
    }
    setBusy(true);
    try {
      await reviewSubmission(item.id, approve, { reason, categoryId, points });
      setNote(approve ? 'Approved and published.' : 'Rejected. The student was told.');
      await load();
    } catch (e) {
      setNote(e instanceof Error ? e.message : 'Something went wrong.');
    }
    setBusy(false);
  }

  if (error) return <EmptyState title="We couldn't load the requests">{error} If this is new, run supabase/053_student_events.sql first.</EmptyState>;
  if (items === null) return <Loading label="Loading event requests" />;
  const waiting = items.filter((i) => i.status === 'pending');
  const done = items.filter((i) => i.status !== 'pending');

  return (
    <div className="admin-page">
      {note && <p className="form-notice" role="status">{note}</p>}
      <h2>Waiting for you ({waiting.length})</h2>
      {waiting.length === 0 ? (
        <EmptyState title="Nothing waiting">New events from students appear here.</EmptyState>
      ) : (
        waiting.map((item) => (
          <Card key={item.id}>
            <h3>{item.name}</h3>
            <p className="text-small text-secondary">Sent by <strong>{item.username}</strong> · {new Date(item.createdAt).toLocaleString()}</p>
            <p className="text-small">{new Date(item.startsAt).toLocaleString()} to {new Date(item.expiresAt).toLocaleString()}{item.locationText ? ` · ${item.locationText}` : ''}</p>
            {item.imagePath && <img className="picture-preview event-pic" src={pictureUrl(item.imagePath)} alt="Picture sent with this event" />}
            {item.description && <p>{item.description}</p>}
            {(item.contactName || item.contactPhone || item.contactLink) && <p className="text-small text-secondary">Contact: {[item.contactName, item.contactPhone, item.contactLink].filter(Boolean).join(' · ')}</p>}
            <SelectField label="Type (change it if the student chose wrong)" value={picks[item.id]?.category ?? String(item.categoryId ?? '')} onChange={(e) => setPicks({ ...picks, [item.id]: { category: e.target.value, points: picks[item.id]?.points ?? '0' } })}>
              <option value="">Other</option>
              {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </SelectField>
            <TextField label="Crumb Points for reading it (0 to 50)" type="number" min={0} max={50} value={picks[item.id]?.points ?? '0'} onChange={(e) => setPicks({ ...picks, [item.id]: { category: picks[item.id]?.category ?? String(item.categoryId ?? ''), points: e.target.value } })} />
            <div className="ann__actions">
              <Button disabled={busy} onClick={() => void review(item, true)}>Approve</Button>
              <Button variant="secondary" disabled={busy} onClick={() => void review(item, false)}>Reject</Button>
            </div>
          </Card>
        ))
      )}
      {done.length > 0 && (
        <>
          <h2>Already reviewed</h2>
          <ul className="team__list">
            {done.map((item) => (
              <li key={item.id} className="team__member">
                <div>
                  <strong>{item.name}</strong>
                  <div className="text-small text-secondary">{item.status === 'approved' ? 'Approved' : 'Rejected'} · sent by {item.username}</div>
                </div>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
