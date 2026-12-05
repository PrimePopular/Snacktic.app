import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '../authentication';
import { isDatabaseConfigured } from '../../services/database';
import { getFpSummary } from './findFriendService';
import type { FpSummary } from './findFriend.types';

const listeners = new Set<() => void>();

/** Ask every screen showing Friend Points to check again (after a scan, for example). */
export function refreshFp(): void {
  listeners.forEach((l) => l());
}

/** The signed-in student's Friend Points for the live challenge. null = none (no challenge, not signed in, or still loading). */
export function useFpSummary(): FpSummary | null {
  const { status } = useAuth();
  const [summary, setSummary] = useState<FpSummary | null>(null);

  const load = useCallback(() => {
    if (status !== 'signed-in' || !isDatabaseConfigured) {
      setSummary(null);
      return;
    }
    void getFpSummary().then(setSummary);
  }, [status]);

  useEffect(() => {
    load();
    listeners.add(load);
    const timer = window.setInterval(load, 5 * 60_000);
    return () => {
      listeners.delete(load);
      window.clearInterval(timer);
    };
  }, [load]);

  // The moment the challenge ends the points are gone, so drop them locally without waiting for the next check.
  useEffect(() => {
    if (!summary) return;
    const left = Date.parse(summary.endsAt) - Date.now();
    if (left <= 0) {
      setSummary(null);
      return;
    }
    const timer = window.setTimeout(() => setSummary(null), Math.min(left, 2_000_000_000));
    return () => window.clearTimeout(timer);
  }, [summary]);

  return summary;
}
