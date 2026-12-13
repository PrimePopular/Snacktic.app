import { useEffect, useState } from 'react';
import { useAuth } from '../authentication';
import { claimTourSteps, loadDone, syncTourOwner } from './tourPoints';

/**
 * Invisible, except for one thank-you note. A visitor who did the tour before signing up has points saved on their phone. As soon
 * as they are signed in, they are collected, and a small note says so.
 */
export function TourClaimer() {
  const { status } = useAuth();
  const [earned, setEarned] = useState(0);

  useEffect(() => {
    let active = true;
    if (status === 'signed-out') void syncTourOwner();
    if (status !== 'signed-in') return;
    // The list stays on this phone, so repeating the tour never shows "+1 saved" again. The database pays each part once per account.
    // First make sure the list belongs to this account, so nobody collects the previous account's tour points.
    void syncTourOwner().then(() => {
      const steps = loadDone();
      if (!active || steps.length === 0) return undefined;
      return claimTourSteps(steps);
    }).then((points) => {
      if (points === undefined) return;
      if (!active || points <= 0) return;
      setEarned(points);
      window.setTimeout(() => setEarned(0), 4500);
    });
    return () => {
      active = false;
    };
  }, [status]);

  if (earned <= 0) return null;
  return (
    <p className="tour-toast tour-toast--global" role="status">
      You earned {earned} Crumb {earned === 1 ? 'Point' : 'Points'} for the tour
    </p>
  );
}
