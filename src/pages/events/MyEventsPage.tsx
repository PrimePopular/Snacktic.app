import { earnEventCreator } from '../../features/badges';
import { useCallback, useEffect, useId, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { useAuth } from '../../features/authentication';
import { deleteMySubmission, listCategories, listMySubmissions, submitEvent } from '../../features/events';
import type { EventCategory, EventSubmission } from '../../features/events';
import { pictureUrl, removePicture, uploadSubmissionPicture } from '../../services/pictures';
import { Button, Card, EmptyState, Loading, Modal, PageHeader, SelectField, TextAreaField, TextField } from '../../shared/components';
import '../profile/profile.css';

interface Form { image: string; name: string; description: string; categoryId: string; starts: string; ends: string; location: string; contactName: string; contactPhone: string; contactLink: string }
const empty: Form = { image: '', name: '', description: '', categoryId: '', starts: '', ends: '', location: '', contactName: '', contactPhone: '', contactLink: '' };
const STEP_NAMES = ['Picture', 'About it', 'When & where', 'Contact'] as const;

/** The first thing wrong in steps `from` to `to` (inclusive), or null. Each step is checked before moving on. */
function firstProblem(f: Form, from: number, to: number): string | null {
  for (let step = from; step <= to; step += 1) {
    if (step === 0 && !f.image) return 'Add a picture for your event.';
    if (step === 1) {
      if (f.name.trim().length < 3) return 'Give your event a name (at least 3 letters).';
      if (f.description.trim().length < 10) return 'Tell people what it is about (at least a sentence).';
      if (!f.categoryId) return 'Choose a type for your event.';
    }
    if (step === 2) {
      if (!f.starts || !f.ends) return 'Choose when it starts and when it ends.';
      if (new Date(f.ends) <= new Date(f.starts)) return 'It must end after it starts.';
      if (new Date(f.ends).getTime() <= Date.now()) return 'The event must end in the future.';
      if (f.location.trim().length < 2) return 'Say where it is.';
    }
  }
  return null;
}

const GUIDE_KEY = 'snacktic.eventGuideSeen';
const STATUS_TEXT = { pending: 'Waiting for approval', approved: 'Live on Discover', rejected: 'Not approved' } as const;

/** Students send events here. An admin approves them before anyone else sees them. */
export default function MyEventsPage() {
  const auth = useAuth();
  const userId = auth.profile?.id ?? null;
  const [items, setItems] = useState<EventSubmission[] | null>(null);
  const [categories, setCategories] = useState<EventCategory[]>([]);
  const [form, setForm] = useState<Form>(empty);
  const [busy, setBusy] = useState(false);
  const [step, setStep] = useState(0);
  const formRef = useRef<HTMLFormElement>(null);
  // 100 approved events earn the Event Creator badge.
  useEffect(() => { void earnEventCreator(); }, []);
  // Each new step starts at the top of the form so the progress bar stays in view.
  useEffect(() => {
    if (step > 0) formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, [step]);
  const [uploading, setUploading] = useState(false);
  const [guideOpen, setGuideOpen] = useState(false);
  const guideTitle = useId();
  const [message, setMessage] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);

  const load = useCallback(async () => {
    if (!userId) return;
    try {
      setItems(await listMySubmissions(userId));
    } catch {
      setItems([]);
    }
  }, [userId]);
  // The first time a student comes here, a short guide explains how it works and what the picture must look like.
  useEffect(() => {
    try {
      if (!localStorage.getItem(GUIDE_KEY)) setGuideOpen(true);
    } catch {
      setGuideOpen(true);
    }
  }, []);
  const closeGuide = () => {
    setGuideOpen(false);
    try {
      localStorage.setItem(GUIDE_KEY, '1');
    } catch {
      /* the guide just shows again next time */
    }
  };
  async function pickPicture(file: File | undefined) {
    if (!file) return;
    setUploading(true);
    setMessage(null);
    try {
      const path = await uploadSubmissionPicture(file);
      if (form.image) void removePicture(form.image);
      setForm((f) => ({ ...f, image: path }));
    } catch (error) {
      setMessage({ kind: 'error', text: error instanceof Error ? error.message : 'Could not upload that picture.' });
    }
    setUploading(false);
  }
  useEffect(() => {
    void load();
    void listCategories('event').then((c) => setCategories(c.filter((x) => x.active))).catch(() => undefined);
  }, [load]);

  if (auth.status !== 'signed-in') {
    return (
      <>
        <PageHeader title="Add your event" />
        <EmptyState title="Sign in to add an event" action={<Button to="/profile">Sign in or create an account</Button>}>
          Anyone with an account can send an event. We check it first, then it appears on Discover.
        </EmptyState>
      </>
    );
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    setMessage(null);
    const problem = firstProblem(form, 0, 3);
    if (problem) return setMessage({ kind: 'error', text: problem });
    const startsAt = new Date(form.starts);
    const expiresAt = new Date(form.ends);
    if (expiresAt <= startsAt) return setMessage({ kind: 'error', text: 'It must end after it starts.' });
    if (expiresAt.getTime() <= Date.now()) return setMessage({ kind: 'error', text: 'The event must end in the future.' });
    setBusy(true);
    try {
      await submitEvent({
        name: form.name.trim(), description: form.description.trim(), categoryId: form.categoryId ? Number(form.categoryId) : null,
        startsAt: startsAt.toISOString(), expiresAt: expiresAt.toISOString(), locationText: form.location.trim(),
        contactName: form.contactName.trim(), contactPhone: form.contactPhone.trim(), contactLink: form.contactLink.trim(), imagePath: form.image,
      });
      setForm(empty);
      setStep(0);
      setMessage({ kind: 'ok', text: 'Sent! An admin will check it. You can not edit it after sending, but you can delete it below.' });
      await load();
    } catch (error) {
      setMessage({ kind: 'error', text: error instanceof Error ? error.message : 'Something went wrong.' });
    }
    setBusy(false);
  }

  function next() {
    const problem = firstProblem(form, step, step);
    if (problem) return setMessage({ kind: 'error', text: problem });
    setMessage(null);
    setStep((n) => Math.min(3, n + 1));
  }
  function back() {
    setMessage(null);
    setStep((n) => Math.max(0, n - 1));
  }

  async function remove(item: EventSubmission) {
    const warning = item.status === 'approved' ? 'This will also remove it from Discover. Delete it?' : 'Delete this event?';
    if (!window.confirm(warning)) return;
    try {
      await deleteMySubmission(item.id);
      await load();
    } catch (error) {
      setMessage({ kind: 'error', text: error instanceof Error ? error.message : 'Something went wrong.' });
    }
  }

  return (
    <>
      <PageHeader title="Add your event" description="Anyone can send an event. An admin checks it first, then it shows on Discover." />
      <Card>
        <form ref={formRef} className="auth-form" onSubmit={(e) => void submit(e)} noValidate>
          <div className="progress-bar" role="progressbar" aria-valuemin={1} aria-valuemax={4} aria-valuenow={step + 1} aria-label={`Step ${step + 1} of 4`}>
            <span style={{ width: `${((step + 1) / 4) * 100}%` }} />
          </div>
          <ol className="steps" aria-hidden="true">
            {STEP_NAMES.map((name, i) => (
              <li key={name} className={`steps__item ${i < step ? 'steps__item--done' : ''} ${i === step ? 'steps__item--now' : ''}`}>
                <span className="steps__dot">{i < step ? '✓' : i + 1}</span>
                <span className="steps__name">{name}</span>
              </li>
            ))}
          </ol>

          {step === 0 && (
            <div className="auth-step" key="s0">
              <h2 className="auth-step__title">Add a picture</h2>
              <p className="text-small text-secondary">This is the first thing people see. Wide pictures look best. We crop it to a 16:10 shape (like 1200 x 750), so keep the important part in the middle. <button type="button" className="link-button" onClick={() => setGuideOpen(true)}>How does this work?</button></p>
              {form.image ? <img className="picture-preview event-pic" src={pictureUrl(form.image)} alt="Your event picture" /> : <div className="event-pic event-pic--empty" aria-hidden="true">16:10</div>}
              <label className="btn btn--secondary picture-pick">
                {uploading ? 'Uploading…' : form.image ? 'Change picture' : 'Choose picture'}
                <input type="file" accept="image/*" className="visually-hidden" disabled={uploading} onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; void pickPicture(f); }} />
              </label>
            </div>
          )}
          {step === 1 && (
            <div className="auth-step" key="s1">
              <h2 className="auth-step__title">What is it about?</h2>
              <TextField label="Event name" value={form.name} maxLength={120} onChange={(e) => setForm({ ...form, name: e.target.value })} />
              <TextAreaField label="Tell people about it" value={form.description} maxLength={2000} onChange={(e) => setForm({ ...form, description: e.target.value })} />
              <SelectField label="Type" value={form.categoryId} onChange={(e) => setForm({ ...form, categoryId: e.target.value })}>
                <option value="">Choose a type</option>
                {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </SelectField>
            </div>
          )}
          {step === 2 && (
            <div className="auth-step" key="s2">
              <h2 className="auth-step__title">When and where?</h2>
              <TextField label="Starts" type="datetime-local" value={form.starts} onChange={(e) => setForm({ ...form, starts: e.target.value })} />
              <TextField label="Ends (it disappears after this)" type="datetime-local" value={form.ends} onChange={(e) => setForm({ ...form, ends: e.target.value })} />
              <TextField label="Where" value={form.location} maxLength={200} onChange={(e) => setForm({ ...form, location: e.target.value })} />
            </div>
          )}
          {step === 3 && (
            <div className="auth-step" key="s3">
              <h2 className="auth-step__title">Who can people contact?</h2>
              <p className="text-small text-secondary">Optional, but it helps people reach you. Then send it: an admin checks it first. You can not edit it after sending, only delete it.</p>
              <TextField label="Contact name" value={form.contactName} maxLength={80} onChange={(e) => setForm({ ...form, contactName: e.target.value })} />
              <TextField label="Contact phone" inputMode="tel" value={form.contactPhone} maxLength={30} onChange={(e) => setForm({ ...form, contactPhone: e.target.value })} />
              <TextField label="Link (starts with https://)" value={form.contactLink} maxLength={300} onChange={(e) => setForm({ ...form, contactLink: e.target.value })} />
            </div>
          )}

          {message && <p className={message.kind === 'ok' ? 'form-notice' : 'form-error'} role="status">{message.text}</p>}
          <div className="ann__actions">
            {step > 0 && <Button variant="secondary" onClick={back}>Back</Button>}
            {step < 3 ? <Button disabled={uploading} onClick={next}>Next</Button> : <Button type="submit" disabled={busy || uploading}>Send for approval</Button>}
          </div>
        </form>
      </Card>

      <h2>Your events</h2>
      {items === null ? (
        <Loading label="Loading your events" />
      ) : items.length === 0 ? (
        <EmptyState title="Nothing sent yet">Events you send will show here with their status.</EmptyState>
      ) : (
        <ul className="team__list">
          {items.map((item) => (
            <li key={item.id} className="team__member">
              <div>
                <strong>{item.name}</strong>
                <div className="text-small text-secondary">{STATUS_TEXT[item.status]} · {new Date(item.startsAt).toLocaleDateString()}</div>
                {item.status === 'rejected' && item.rejectReason && <div className="text-small">Reason: {item.rejectReason}</div>}
              </div>
              <Button variant="ghost" onClick={() => void remove(item)}>Delete</Button>
            </li>
          ))}
        </ul>
      )}

      <Modal open={guideOpen} onClose={closeGuide} labelledBy={guideTitle}>
        <div className="buy-sheet event-guide">
          <h2 id={guideTitle}>Adding an event</h2>
          <ol className="event-guide__steps">
            <li><strong>Add a picture.</strong> Wide pictures look best. We crop it to a 16:10 shape (like 1200 x 750), so keep the important part in the middle.</li>
            <li><strong>Fill in the details.</strong> Name, what it is about, type, start, end and where are all required. A contact name or phone number is optional, but it helps people reach you.</li>
            <li><strong>Send it.</strong> An admin checks every event before anyone sees it. If something is missing or unclear, it may not be approved, and you will see the reason.</li>
            <li><strong>You can not edit after sending.</strong> Check everything first. You can delete an event if you need to.</li>
          </ol>
          <Button onClick={closeGuide}>Got it</Button>
        </div>
      </Modal>
    </>
  );
}
