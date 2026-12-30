import { useEffect, useState } from 'react';
import { pollResults, pollVote } from './spreadService';
import type { PollResult } from './spreadService';

/** A poll under a post. Tap an option to vote; the numbers appear once you have voted. Votes are final and nobody sees who voted what. */
export function PollBox({ postId, options, canVote, guest }: { postId: string; options: string[]; canVote: boolean; guest: boolean }) {
  const [res, setRes] = useState<PollResult | null | undefined>(undefined);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    let live = true;
    if (guest) { setRes(null); return; }
    void pollResults(postId, options.length).then((r) => live && setRes(r)).catch(() => live && setRes(null));
    return () => { live = false; };
  }, [postId, options.length, guest]);

  async function vote(i: number) {
    if (busy) return;
    if (guest) { setError('Create a free account to vote.'); return; }
    setBusy(true); setError('');
    try {
      await pollVote(postId, i);
      setRes(await pollResults(postId, options.length));
    } catch (e) { setError(e instanceof Error ? e.message : 'Could not save your vote.'); }
    setBusy(false);
  }

  if (res === undefined) return <div className="sp-poll sp-poll--wait" aria-hidden="true" />;
  const total = res ? res.counts.reduce((a, b) => a + b, 0) : 0;
  if (!res && canVote) {
    return (
      <div className="sp-poll" role="group" aria-label="Poll. Tap an option to vote.">
        {options.map((o, i) => <button key={i} type="button" className="sp-poll__opt" disabled={busy} onClick={() => void vote(i)}>{o}</button>)}
        {error && <p className="form-error" role="alert">{error}</p>}
      </div>
    );
  }
  return (
    <div className="sp-poll" role="group" aria-label="Poll results">
      {options.map((o, i) => {
        const n = res?.counts[i] ?? 0;
        const pct = total ? Math.round((n / total) * 100) : 0;
        return (
          <div key={i} className={`sp-poll__bar${res?.mine === i ? ' is-mine' : ''}`}>
            <span className="sp-poll__fill" style={{ width: `${pct}%` }} />
            <span className="sp-poll__t">{o}{res?.mine === i ? ' ✓' : ''}</span>
            <b>{pct}%</b>
          </div>
        );
      })}
      <p className="sp-poll__n">{total} {total === 1 ? 'vote' : 'votes'}{!canVote && !guest ? ' · your poll' : ''}</p>
      {error && <p className="form-error" role="alert">{error}</p>}
    </div>
  );
}
