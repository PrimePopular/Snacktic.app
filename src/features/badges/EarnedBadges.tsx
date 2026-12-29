import { useEffect, useState } from 'react';
import { useAuth } from '../authentication';
import { decideEventCreator, eventCreatorRequests, streakWinners } from './earnedService';
import type { CreatorRequest, StreakWinner } from './earnedService';
import { toast } from '../../shared/toast';

/** Admins only: Event Creator requests waiting for a yes. How badges are earned is never shown to anyone. */
export function EarnedBadges() {
  const { profile } = useAuth();
  const isTeam = profile?.role === 'owner' || profile?.role === 'admin';
  const [reqs, setReqs] = useState<CreatorRequest[]>([]);
  const [wins, setWins] = useState<StreakWinner[]>([]);
  useEffect(() => { if (isTeam) { void eventCreatorRequests().then(setReqs); void streakWinners().then(setWins); } }, [isTeam]);
  if (!isTeam || (reqs.length === 0 && wins.length === 0)) return null;
  async function decide(r: CreatorRequest, ok: boolean) {
    try { await decideEventCreator(r.userId, ok); setReqs((c) => c.filter((x) => x.userId !== r.userId)); toast(ok ? `${r.username} is now an Event Creator` : 'Request declined', 'ok'); } catch (e) { toast(e instanceof Error ? e.message : 'Could not save that.', 'bad'); }
  }
  return (
    <section className="earned" aria-label="Badge requests">
      {reqs.length > 0 && <h3 className="pf-sub">Event Creator requests</h3>}
      {reqs.length > 0 && (
        <ul className="earned__list">
          {reqs.map((r) => (
            <li key={r.userId} className="earned__item">
              <span className="earned__emoji" aria-hidden="true">🎟️</span>
              <span className="earned__text"><strong>{r.username} wants the Event Creator badge</strong><small>{r.events} approved events</small></span>
              <button type="button" className="pf-share" onClick={() => void decide(r, true)}>Approve</button>
              <button type="button" className="pf-share" onClick={() => void decide(r, false)}>No</button>
            </li>
          ))}
        </ul>
      )}
      {wins.length > 0 && <h3 className="pf-sub">Hundred-day winners (give them their thank-you item)</h3>}
      {wins.length > 0 && (
        <ul className="earned__list">
          {wins.map((w) => (
            <li key={w.userId} className="earned__item">
              <span className="earned__emoji" aria-hidden="true">🔥</span>
              <span className="earned__text"><strong>{w.username}</strong><small>{new Date(w.at).toLocaleDateString()}</small></span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
