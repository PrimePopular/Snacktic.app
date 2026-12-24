import { useCallback, useEffect, useState } from 'react';
import { ownerSpreadBoost, ownerSpreadOverview, ownerSpreadRules, ownerSpreadViewsFrom } from '../../features/spread';
import type { OwnerSpreadPost } from '../../features/spread';
import { Button, Card, Loading, TextField } from '../../shared/components';

/**
 * Owner only. Real views and shown views side by side for every post, the slow view boost, and the number of views a post needs before
 * other people see its count.
 */
export function SpreadAdminPage() {
  const [posts, setPosts] = useState<OwnerSpreadPost[] | null>(null);
  const [message, setMessage] = useState('');
  const [from, setFrom] = useState('0');
  const [maxTap, setMaxTap] = useState('10');
  const [claimAfter, setClaimAfter] = useState('7');
  const [windowDays, setWindowDays] = useState('14');
  const [total, setTotal] = useState<Record<string, string>>({});
  const [days, setDays] = useState<Record<string, string>>({});

  const load = useCallback(async () => {
    try {
      const list = await ownerSpreadOverview();
      setPosts(list);
      setFrom(String(list[0]?.viewsFrom ?? 0));
    } catch (e) {
      setPosts([]);
      setMessage(e instanceof Error ? e.message : 'Could not load posts.');
    }
  }, []);
  useEffect(() => { void load(); }, [load]);

  async function run(fn: () => Promise<void>, ok: string) {
    setMessage('');
    try { await fn(); setMessage(ok); await load(); } catch (e) { setMessage(e instanceof Error ? e.message : 'Something went wrong.'); }
  }

  if (!posts) return <Loading label="Loading posts" />;
  return (
    <div style={{ display: "grid", gap: 16 }}>
      <Card>
        <h2>Spread</h2>
        <p className="text-secondary">Real views are what students actually opened. Shown views add your boost on top, rising slowly. Views never pay points yet.</p>
        <TextField label="Show a post's view count to others from" type="number" value={from} onChange={(e) => setFrom(e.target.value)} hint="0 shows it always. Below this number only the poster sees it." />
        <Button onClick={() => void run(() => ownerSpreadViewsFrom(Number(from) || 0), 'Saved.')}>Save</Button>
        <h3>Points rules</h3>
        <TextField label="Most a student can give in one tap" type="number" value={maxTap} onChange={(e) => setMaxTap(e.target.value)} hint="Admins and you can give any amount, from your own balance." />
        <TextField label="A post can be claimed after (days)" type="number" value={claimAfter} onChange={(e) => setClaimAfter(e.target.value)} />
        <TextField label="Days to claim before points go back to the givers" type="number" value={windowDays} onChange={(e) => setWindowDays(e.target.value)} />
        <Button onClick={() => void run(() => ownerSpreadRules(Number(maxTap) || 10, Number(claimAfter) || 7, Number(windowDays) || 14), 'Rules saved.')}>Save rules</Button>
        {message && <p role="status">{message}</p>}
      </Card>
      {posts.length === 0 && <p className="text-secondary">No posts yet.</p>}
      {posts.map((p) => (
        <Card key={p.id}>
          <p><strong>{p.username}</strong> {p.deleted && <em>(deleted)</em>}</p>
          <p className="text-secondary">{p.body || '(picture only)'}</p>
          <p>Real views <strong>{p.realViews}</strong> · Shown <strong>{p.shownViews}</strong> · Boost <strong>{p.boostTotal}</strong> over {p.boostDays} days{p.showViews ? '' : ' · poster hides views'}</p>
          <div style={{ display: "grid", gap: 12 }}>
            <TextField label="Extra views" type="number" value={total[p.id] ?? ''} onChange={(e) => setTotal({ ...total, [p.id]: e.target.value })} />
            <TextField label="Over days" type="number" value={days[p.id] ?? '3'} onChange={(e) => setDays({ ...days, [p.id]: e.target.value })} />
          </div>
          <Button onClick={() => void run(() => ownerSpreadBoost(p.id, Number(total[p.id]) || 0, Number(days[p.id]) || 3), 'Boost set. 0 removes it.')}>Set boost</Button>
        </Card>
      ))}
    </div>
  );
}
