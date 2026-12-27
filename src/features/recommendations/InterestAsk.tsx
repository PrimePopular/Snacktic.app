import { useEffect, useId, useState } from 'react';
import { useAuth } from '../authentication';
import { Button, Modal } from '../../shared/components';
import { toast } from '../../shared/toast';
import { myInterestState, setMyInterests, TOPIC_CHOICES } from './topicPicks';
import './interestAsk.css';

/** Asked once, a few seconds after someone signs in: "What are you into?" The picks lean the Feed towards them from the first post. */
export function InterestAsk() {
  const { status } = useAuth();
  const [open, setOpen] = useState(false);
  const [picked, setPicked] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const titleId = useId();
  useEffect(() => {
    if (status !== 'signed-in') return undefined;
    let t = 0;
    void myInterestState().then((s) => { if (s && !s.asked) t = window.setTimeout(() => setOpen(true), 4000); });
    return () => window.clearTimeout(t);
  }, [status]);
  async function done(skip: boolean) {
    setBusy(true);
    try { await setMyInterests(skip ? [] : picked, skip); setOpen(false); if (!skip) toast('Saved. Your Feed will lean towards these.', 'ok'); } catch { toast('Could not save that. Try again.', 'bad'); } finally { setBusy(false); }
  }
  return (
    <Modal open={open} onClose={() => void done(true)} labelledBy={titleId}>
      <div className="ia">
        <h2 id={titleId}>What are you into?</h2>
        <p className="text-secondary">Pick a few. Your Feed starts with more of these, and learns as you go.</p>
        <div className="ia__chips">
          {TOPIC_CHOICES.map((c) => (
            <button key={c.id} type="button" className="ia__chip" aria-pressed={picked.includes(c.id)} onClick={() => setPicked((p) => (p.includes(c.id) ? p.filter((x) => x !== c.id) : [...p, c.id]))}>
              <span aria-hidden="true">{c.emoji}</span> {c.label}
            </button>
          ))}
        </div>
        <Button onClick={() => void done(false)} disabled={busy || picked.length === 0}>{picked.length === 0 ? 'Pick at least one' : 'Show me more of these'}</Button>
        <button type="button" className="link-button" onClick={() => void done(true)} disabled={busy}>Skip for now</button>
      </div>
    </Modal>
  );
}
