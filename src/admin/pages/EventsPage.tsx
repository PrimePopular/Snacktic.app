import { useCallback, useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import {
  createCategory,
  createEvent,
  deleteEvent,
  listAllEvents,
  listCategories,
  setEventPublished,
  updateEvent,
} from '../../features/events';
import type { EventCategory, EventItem } from '../../features/events';
import { backfillThumbnails, pictureUrl } from '../../services/pictures';
import { Button, CheckboxField, EmptyState, Loading, TextAreaField, TextField } from '../../shared/components';
import { safeLink } from '../../shared/url';
import { CategoryPicker } from '../components/CategoryPicker';
import { PictureField } from '../components/PictureField';
import { usePictureEditor } from '../usePictureEditor';

type LoadState =
  | { kind: 'loading' }
  | { kind: 'error'; message: string }
  | { kind: 'ready'; events: EventItem[]; categories: EventCategory[] };

interface FormState {
  name: string;
  description: string;
  categoryId: string; // '' or a category number
  starts: string; // datetime-local value
  ends: string;
  locationText: string;
  contactName: string;
  contactPhone: string;
  contactLink: string;
  points: string;
  /** Pick the points at random between randMin and randMax when saving. On for new events. */
  randomPts: boolean;
  randMin: string;
  randMax: string;
  published: boolean;
}

const emptyForm: FormState = {
  name: '',
  description: '',
  categoryId: '',
  starts: '',
  ends: '',
  locationText: '',
  contactName: '',
  contactPhone: '',
  contactLink: '',
  points: '0',
  randomPts: true,
  randMin: '1',
  randMax: '10',
  published: true,
};

type Errors = { name?: string; description?: string; locationText?: string; starts?: string; ends?: string; contactPhone?: string; contactLink?: string; points?: string };

function toLocalInput(iso: string): string {
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

const whenFormat = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });

/** Create, edit, hide and delete events: picture, category number and who to contact. Owner and helper admins. */
/** The shape of an event picture (width / height). Change this one number when events move to a vertical card. */
const EVENT_PICTURE_ASPECT = 16 / 10;

export function EventsPage() {
  const [state, setState] = useState<LoadState>({ kind: 'loading' });
  const [previews, setPreviews] = useState({ busy: false, text: '' });
  const [editing, setEditing] = useState<'new' | EventItem | null>(null);
  const [form, setForm] = useState<FormState>(emptyForm);
  const [errors, setErrors] = useState<Errors>({});
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [tab, setTab] = useState<'now' | 'ended'>('now');
  const picture = usePictureEditor();

  const load = useCallback(async () => {
    setState({ kind: 'loading' });
    try {
      const [events, categories] = await Promise.all([listAllEvents(), listCategories('event')]);
      setState({ kind: 'ready', events, categories });
    } catch (error) {
      console.error('[admin] events', error);
      setState({ kind: 'error', message: error instanceof Error ? error.message : 'Something went wrong.' });
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  function openForm(target: 'new' | EventItem) {
    setErrors({});
    setMessage(null);
    if (target === 'new') {
      setForm(emptyForm);
      picture.reset(null);
    } else {
      setForm({
        name: target.name,
        description: target.description,
        categoryId: target.categoryId === null ? '' : String(target.categoryId),
        starts: toLocalInput(target.startsAt),
        ends: toLocalInput(target.expiresAt),
        locationText: target.locationText,
        contactName: target.contactName,
        contactPhone: target.contactPhone,
        contactLink: target.contactLink,
        points: String(target.points),
        randomPts: false,
        randMin: '1',
        randMax: '10',
        published: target.published,
      });
      picture.reset(target.imagePath);
    }
    setEditing(target);
  }

  async function closeForm() {
    await picture.discard();
    setEditing(null);
  }

  async function run(action: () => Promise<void>, success: string) {
    setBusy(true);
    setMessage(null);
    try {
      await action();
      setEditing(null);
      await load();
      setMessage(success);
    } catch (error) {
      console.error('[admin] events', error);
      setMessage(error instanceof Error ? error.message : 'Something went wrong.');
    }
    setBusy(false);
  }

  async function addCategory(name: string) {
    await createCategory(name, 'event');
    const categories = await listCategories('event');
    setState((current) => (current.kind === 'ready' ? { ...current, categories } : current));
    const created = categories.find((c) => c.name.toLowerCase() === name.toLowerCase());
    if (created) setForm((f) => ({ ...f, categoryId: String(created.id) }));
  }

  function handleSave(event: FormEvent) {
    event.preventDefault();
    const next: Errors = {};
    const name = form.name.trim();
    if (name.length < 1 || name.length > 120) next.name = 'Enter a name (up to 120 characters).';
    if (form.description.trim().length < 5) next.description = 'Add a description so students know what the event is.';
    if (form.locationText.trim().length < 2) next.locationText = 'Say where it is happening.';
    if (!form.starts) next.starts = 'Choose when it starts.';
    if (!form.ends) next.ends = 'Choose when it ends. It disappears from the app after this.';
    if (form.starts && form.ends && new Date(form.ends) <= new Date(form.starts)) next.ends = 'The end must be after the start.';
    if (form.contactLink.trim() && !safeLink(form.contactLink)) next.contactLink = 'Enter a full link that starts with https://';
    const pts = Number(form.points || '0');
    const lo = Number(form.randMin || '0');
    const hi = Number(form.randMax || '0');
    if (form.randomPts) {
      if (!Number.isInteger(lo) || !Number.isInteger(hi) || lo < 0 || hi > 50 || lo > hi) next.points = 'Use whole numbers from 0 to 50, with the first not above the second.';
    } else if (!Number.isInteger(pts) || pts < 0 || pts > 50) next.points = 'Use a whole number from 0 to 50.';
    if (!/^[0-9+()\-\s]{0,25}$/.test(form.contactPhone)) next.contactPhone = 'Use numbers only (spaces, + and brackets are fine).';
    setErrors(next);
    if (Object.keys(next).length > 0) return;

    const chosen = form.randomPts ? Math.floor(Number(form.randMin) + Math.random() * (Number(form.randMax) - Number(form.randMin) + 1)) : Number(form.points || '0');
    const input = {
      name,
      description: form.description,
      categoryId: form.categoryId === '' ? null : Number(form.categoryId),
      startsAt: new Date(form.starts).toISOString(),
      expiresAt: new Date(form.ends).toISOString(),
      locationText: form.locationText,
      imagePath: picture.imagePath,
      contactName: form.contactName,
      contactPhone: form.contactPhone,
      contactLink: form.contactLink,
      // Only sent when the event has points, or had them before, so saving works before supabase/036 is run.
      ...(chosen > 0 || (editing !== 'new' && editing && editing.points > 0) ? { points: chosen } : {}),
      published: form.published,
    };

    const saving = editing;
    void run(async () => {
      if (saving === 'new') await createEvent(input);
      else if (saving) await updateEvent(saving.id, input);
      await picture.commit();
    }, saving === 'new' ? 'Event published.' : 'Event updated.');
  }

  if (editing) {
    const categories = state.kind === 'ready' ? state.categories : [];

    return (
      <section aria-labelledby="events-heading" className="ann">
        <h1 id="events-heading">{editing === 'new' ? 'New event' : 'Edit event'}</h1>
        <form className="ann__form" onSubmit={handleSave} noValidate>
          <TextField label="Event name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} error={errors.name} maxLength={120} />
          <TextAreaField label="Description" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} error={errors.description} hint="What should people know? Students see this when they open the event." />
          <PictureField imagePath={picture.imagePath} uploading={picture.uploading} error={picture.error} onPick={(file) => void picture.pick(file)} onRemove={() => void picture.remove()} fitAspect={EVENT_PICTURE_ASPECT} fitTitle="Fit the event picture" />
          <TextField label="Starts" type="datetime-local" value={form.starts} onChange={(e) => setForm({ ...form, starts: e.target.value })} error={errors.starts} />
          <TextField label="Ends (disappears after this)" type="datetime-local" value={form.ends} onChange={(e) => setForm({ ...form, ends: e.target.value })} error={errors.ends} />
          <TextField label="Where" value={form.locationText} onChange={(e) => setForm({ ...form, locationText: e.target.value })} error={errors.locationText} hint="For example: Student corner kiosk." />
          <CategoryPicker label="Category" categories={categories} value={form.categoryId} onChange={(v) => setForm({ ...form, categoryId: v })} onAdd={addCategory} />

          <details className="form-more" open={Boolean(form.randomPts || form.contactName || form.contactLink || form.contactPhone || Number(form.points) > 0)}>
            <summary>Points and contact (optional)</summary>
            <div className="form-more__body">
              <label className="adm-check"><input type="checkbox" checked={form.randomPts} onChange={(e) => setForm({ ...form, randomPts: e.target.checked })} /> Pick the points for me, at random</label>
              {form.randomPts ? (
                <div className="adm-pair">
                  <TextField label="At least" type="number" inputMode="numeric" min={0} max={50} value={form.randMin} onChange={(e) => setForm({ ...form, randMin: e.target.value })} />
                  <TextField label="At most" type="number" inputMode="numeric" min={0} max={50} value={form.randMax} onChange={(e) => setForm({ ...form, randMax: e.target.value })} error={errors.points} hint="Each event gets a random whole number in this range when you save it. A signed-in student earns it once, after keeping the event open for a few seconds." />
                </div>
              ) : (
              <TextField label="Crumb Points for looking at this event" type="number" inputMode="numeric" min={0} max={50} value={form.points} onChange={(e) => setForm({ ...form, points: e.target.value })} error={errors.points} hint="0 means none. A signed-in student earns these once, after keeping the event open for a few seconds (you set the seconds in Points and limits). The amount is not shown to students in advance." />
              )}
              <fieldset className="form-group">
                <legend>Who to contact</legend>
                <p className="field__hint">Students see these as buttons they can tap for more information.</p>
                <TextField label="Contact name" value={form.contactName} onChange={(e) => setForm({ ...form, contactName: e.target.value })} maxLength={60} hint="For example: Chidi, event organiser." />
                <TextField
                  label="Message link"
                  type="url"
                  inputMode="url"
                  value={form.contactLink}
                  onChange={(e) => setForm({ ...form, contactLink: e.target.value })}
                  error={errors.contactLink}
                  hint="A WhatsApp link or any web link. WhatsApp links look like https://wa.me/ followed by the number with country code, no plus or spaces."
                />
                <TextField label="Phone number" type="tel" inputMode="tel" value={form.contactPhone} onChange={(e) => setForm({ ...form, contactPhone: e.target.value })} error={errors.contactPhone} hint="Students can tap it to call." maxLength={25} />
              </fieldset>
            </div>
          </details>

          <CheckboxField checked={form.published} onChange={(e) => setForm({ ...form, published: e.target.checked })}>
            Visible in the app
          </CheckboxField>

          {message && (
            <p className="form-error" role="alert">
              {message}
            </p>
          )}
          <div className="ann__actions">
            <Button type="submit" disabled={busy || picture.uploading}>
              {busy ? 'Saving…' : 'Save'}
            </Button>
            <Button variant="secondary" disabled={busy} onClick={() => void closeForm()}>
              Cancel
            </Button>
          </div>
        </form>
      </section>
    );
  }

  async function makePreviews() {
    setPreviews({ busy: true, text: 'Starting...' });
    try {
      const r = await backfillThumbnails((done, total) => setPreviews({ busy: true, text: `${done} of ${total} pictures done` }));
      setPreviews({ busy: false, text: r.made + r.failed === 0 ? 'Every picture already has a small preview.' : `Done. ${r.made} made${r.failed ? `, ${r.failed} could not be made` : ''}.` });
    } catch (e) {
      setPreviews({ busy: false, text: e instanceof Error ? e.message : 'That did not work.' });
    }
  }

  return (
    <section aria-labelledby="events-heading" className="ann">
      <div className="ann__head">
        <div>
          <h1 id="events-heading">Events</h1>
          <p className="text-secondary">Events appear in Discover and on Home until their end time.</p>
        </div>
        <Button onClick={() => openForm('new')}>New event</Button>
      </div>

      {message && (
        <p className="form-notice" role="status">
          {message}
        </p>
      )}

      <p className="text-secondary text-small">
        Small previews make Home and Discover load faster and use less data. New pictures get one automatically.{' '}
        {previews.text}
      </p>
      <Button variant="secondary" disabled={previews.busy} onClick={() => void makePreviews()}>
        {previews.busy ? 'Working...' : 'Make small previews for older pictures'}
      </Button>

      {state.kind === 'loading' && <Loading label="Loading events" />}
      {state.kind === 'error' && (
        <EmptyState title="We couldn't load events" action={<Button onClick={() => void load()}>Try again</Button>}>
          {state.message}
        </EmptyState>
      )}
      {state.kind === 'ready' && state.events.length === 0 && (
        <EmptyState title="No events yet" action={<Button onClick={() => openForm('new')}>Add the first event</Button>}>
          Events you add here show up in students' Discover tab and Home feed.
        </EmptyState>
      )}
      {state.kind === 'ready' && state.events.length > 0 && (() => {
        const isEnded = (e: EventItem) => Date.parse(e.expiresAt) <= Date.now();
        const nowList = state.events.filter((e) => !isEnded(e));
        const endedList = state.events.filter(isEnded);
        const shown = tab === 'now' ? nowList : endedList;
        return (
          <>
            <div className="admin-chips" role="group" aria-label="Show">
              <button type="button" className={`admin-chip${tab === 'now' ? ' is-on' : ''}`} aria-pressed={tab === 'now'} onClick={() => setTab('now')}>Live and upcoming <span>{nowList.length}</span></button>
              <button type="button" className={`admin-chip${tab === 'ended' ? ' is-on' : ''}`} aria-pressed={tab === 'ended'} onClick={() => setTab('ended')}>Ended <span>{endedList.length}</span></button>
            </div>
            {shown.length === 0 && <p className="text-secondary">{tab === 'now' ? 'Nothing live or coming up. Add an event to fill Home and Discover.' : 'No ended events yet.'}</p>}
            <ul className="admin-rows">
              {shown.map((item) => {
                const category = state.categories.find((c) => c.id === item.categoryId);
                return (
                  <li key={item.id} className="admin-row">
                    {item.imagePath ? <img className="admin-row__pic" src={pictureUrl(item.imagePath)} alt="" loading="lazy" /> : <span className="admin-row__pic admin-row__pic--none" aria-hidden="true" />}
                    <div className="admin-row__main">
                      <h2>{item.name}</h2>
                      <p className="admin-row__meta">
                        {whenFormat.format(new Date(item.startsAt))}
                        {category && <span className="badge badge--small">{category.name}</span>}
                        {!item.published && <span className="badge badge--minor badge--small">Hidden</span>}
                      </p>
                    </div>
                    <div className="admin-row__acts">
                      <Button variant="secondary" disabled={busy} onClick={() => openForm(item)}>Edit</Button>
                      <Button variant="ghost" disabled={busy} onClick={() => void run(() => setEventPublished(item.id, !item.published), item.published ? 'Hidden.' : 'Visible again.')}>
                        {item.published ? 'Hide' : 'Show'}
                      </Button>
                      <Button
                        variant="ghost"
                        disabled={busy}
                        onClick={() => {
                          if (window.confirm(`Delete "${item.name}"? This cannot be undone.`)) void run(() => deleteEvent(item), 'Deleted.');
                        }}
                      >
                        Delete
                      </Button>
                    </div>
                  </li>
                );
              })}
            </ul>
          </>
        );
      })()}
    </section>
  );
}
