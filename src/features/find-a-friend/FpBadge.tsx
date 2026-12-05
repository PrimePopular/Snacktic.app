import { useEffect, useState } from 'react';
import { useFpSummary } from './useFpSummary';

function timeLeft(ms: number): string {
  const minutes = Math.max(1, Math.floor(ms / 60_000));
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  if (hours < 48) return `${hours} h ${minutes % 60} min`;
  return `${Math.floor(hours / 24)} days ${hours % 24} h`;
}

/**
 * Friend Points and when they run out. Shown wherever Friend Points appear. Friend Points are only worth something while the
 * challenge is live: the moment it ends they are gone, so the end time is always next to them.
 */
export function FpBadge() {
  const fp = useFpSummary();
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => window.clearInterval(t);
  }, []);
  if (!fp) return null;
  const left = Date.parse(fp.endsAt) - now;
  if (left <= 0) return null;
  return (
    <div className={`fp-badge${fp.endingSoon ? ' fp-badge--soon' : ''}`} role="status">
      <strong>{fp.balance.toLocaleString()} Friend Points</strong>
      <span>Ends in {timeLeft(left)}. They expire when the challenge ends.</span>
      {fp.endingSoon && <em>Ending soon! Use them before they are gone.</em>}
    </div>
  );
}
