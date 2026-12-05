import { useEffect } from 'react';
import { supabase } from '../../services/database';

/**
 * Tracking for tap-to-expand rewards: when a signed-in student opens a reward's details, and for how many seconds it stayed
 * in front of them. The owner sees the totals in Admin, Analysis, Rewards. Failing quietly is on purpose: tracking must never
 * get in the way of browsing, and it never gives or takes points.
 */

/** Records that the details were opened. Returns the id of this view, or null if nothing was recorded. */
async function beginRewardView(rewardId: string): Promise<string | null> {
  if (!supabase) return null;
  try {
    const { data, error } = await supabase.rpc('begin_reward_view', { p_reward: rewardId });
    return error || typeof data !== 'string' ? null : data;
  } catch {
    return null;
  }
}

/** Records how long the details were looked at. */
async function endRewardView(viewId: string, seconds: number): Promise<void> {
  if (!supabase) return;
  try {
    await supabase.rpc('end_reward_view', { p_view: viewId, p_seconds: Math.max(0, Math.round(seconds)) });
  } catch {
    /* nothing to do: the open is still recorded */
  }
}

/**
 * While a reward's details are open (rewardId is set), records the open and the seconds the screen was actually visible.
 * Nothing happens while rewardId is null, so the caller just passes the reward that is currently expanded.
 */
export function useRewardView(rewardId: string | null): void {
  useEffect(() => {
    if (!rewardId) return;
    let viewId: string | null = null;
    let finished = false;
    let sent = false;
    let shownMs = 0;
    let visibleSince: number | null = document.visibilityState === 'visible' ? Date.now() : null;

    const send = () => {
      if (!finished || sent || !viewId) return;
      sent = true;
      void endRewardView(viewId, shownMs / 1000);
    };
    const pause = () => {
      if (visibleSince !== null) {
        shownMs += Date.now() - visibleSince;
        visibleSince = null;
      }
    };
    const onVisibility = () => {
      if (document.visibilityState === 'visible') visibleSince = visibleSince ?? Date.now();
      else pause();
    };
    const finish = () => {
      if (finished) return;
      pause();
      finished = true;
      send();
    };

    void beginRewardView(rewardId).then((id) => {
      viewId = id;
      send();
    });
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pagehide', finish);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pagehide', finish);
      finish();
    };
  }, [rewardId]);
}

export interface RewardViewStat {
  name: string;
  kind: string;
  opens: number;
  viewers: number;
  avgSeconds: number;
  lastOpened: string | null;
}

/** Owner only: for each reward, how often it was opened and how long people looked. */
export async function getRewardViewStats(days: number): Promise<RewardViewStat[]> {
  if (!supabase) throw new Error('The database is not connected yet.');
  const { data, error } = await supabase.rpc('owner_reward_view_stats', { p_days: days });
  if (error) throw new Error(error.message);
  return ((data ?? []) as Record<string, unknown>[]).map((r) => ({
    name: String(r.reward_name),
    kind: String(r.kind),
    opens: Number(r.opens) || 0,
    viewers: Number(r.viewers) || 0,
    avgSeconds: Number(r.avg_seconds) || 0,
    lastOpened: typeof r.last_opened === 'string' ? r.last_opened : null,
  }));
}
