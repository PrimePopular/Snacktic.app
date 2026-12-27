import { useEffect, useState } from 'react';
import { useAuth } from '../authentication';
import { decideEventCreator, EARNED_INFO, eventCreatorRequests } from './earnedService';
import type { CreatorRequest, EarnedSlug } from './earnedService';
import { toast } from '../../shared/toast';

/** Admins only: every badge people can earn, how it is earned, and Event Creator requests waiting for a yes. Everyone else never sees this. */
export function EarnedBadges() {
  const { profile } = useAuth();
  const isTeam = profile?.role === 'owner' || profile?.role === 'admin';
  const isOwner = profile?.role === 'owner';
  const [reqs, setReqs] = useState<CreatorRequest[]>([]);
  useEffect(() => { if (isTeam) void eventCreatorRequests().then(setReqs); }, [isTeam]);
  if (!isTeam || (!isOwner && reqs.length === 0)) return null;
  async function decide(r: CreatorRequest, ok: boolean) {
    try { await decideEventCreator(r.userId, ok); setReqs((c) => c.filter((x) => x.userId !== r.userId)); toast(ok ? `${r.username} is now an Event Creator` : 'Request declined', 'ok'); } catch (e) { toast(e instanceof Error ? e.message : 'Could not save that.', 'bad'); }
  }
  const slugs = Object.keys(EARNED_INFO) as EarnedSlug[];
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
      {isOwner && (
      <details className="earned__owner">
        <summary>Owner only: how each badge is earned</summary>
      <ul className="earned__list">
        {slugs.map((s) => (
          <li key={s} className="earned__item">
            <span className="earned__emoji" aria-hidden="true">{EARNED_INFO[s].emoji}</span>
            <span className="earned__text"><strong>{EARNED_INFO[s].name}</strong><small>{EARNED_INFO[s].how}</small></span>
          </li>
        ))}
      </ul>
      </details>
      )}
    </section>
  );
}
