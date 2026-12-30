import { useCallback, useEffect, useState } from 'react';
import { deleteSpreadPost, getSnackticProfile, ownerDeleteBillboardPosts, ownerSchedulers, ownerSetScheduler, ownerSetSnackticPoster, ownerSetSnackticProfile, ownerSnackticPool, ownerSnackticPosters, ownerSpreadBoost, ownerSpreadOverview, ownerSpreadRules, ownerSpreadViewsFrom } from '../../features/spread';
import type { OwnerSpreadPost, PosterRow } from '../../features/spread';
import { BANNERS } from '../../pages/profile/profileLook';
import { Button, Card, Loading, TextField } from '../../shared/components';
import { toast } from '../../shared/toast';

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
  const [posters, setPosters] = useState<PosterRow[]>([]);
  const [pool, setPool] = useState<number | null>(null);
  const [bio, setBio] = useState('');
  const [banner, setBanner] = useState('sunrise');
  const [schedulers, setSchedulers] = useState<{ username: string }[]>([]);
  const [schedName, setSchedName] = useState('');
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
  const loadPosters = useCallback(async () => {
    try { setPosters(await ownerSnackticPosters()); } catch { setPosters([]); }
    try { setPool(await ownerSnackticPool()); } catch { setPool(null); }
    const info = await getSnackticProfile();
    setBio(info.bio);
    setBanner(info.banner);
  }, []);
  useEffect(() => { void loadPosters(); }, [loadPosters]);
  const loadSchedulers = useCallback(async () => { try { setSchedulers(await ownerSchedulers()); } catch { setSchedulers([]); } }, []);
  useEffect(() => { void loadSchedulers(); }, [loadSchedulers]);

  async function run(fn: () => Promise<void>, ok: string) {
    setMessage('');
    toast('Working…', 'work');
    try { await fn(); setMessage(ok); toast(ok, 'ok'); await load(); } catch (e) { const m = e instanceof Error ? e.message : 'Something went wrong.'; setMessage(m); toast(m, 'bad'); }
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
        <TextField label="Days to claim before unclaimed points expire" type="number" value={windowDays} onChange={(e) => setWindowDays(e.target.value)} />
        <Button onClick={() => void run(() => ownerSpreadRules(Number(maxTap) || 10, Number(claimAfter) || 7, Number(windowDays) || 14), 'Rules saved.')}>Save rules</Button>
        {message && <p role="status">{message}</p>}
      </Card>
      <Card>
        <h2>Snacktic account</h2>
        <p className="text-secondary">Snacktic is a pretend profile with the mascot as its picture. You can always post as it. Pick which admins can too. Nobody can tell who wrote a Snacktic post.</p>
        <p><strong>Snacktic pool: {pool === null ? 'not set up yet (run supabase/081)' : `${pool} points`}</strong></p>
        <p className="text-secondary">Points on posts nobody claimed in time land here. Only you can see this.</p>
        {posters.length === 0 && <p className="text-secondary">No admins yet (or supabase/080 has not been run).</p>}
        {posters.map((a) => (
          <div key={a.userId} className="sp-poster">
            <span>{a.username}</span>
            <Button variant={a.allowed ? 'primary' : 'secondary'} onClick={() => void run(async () => { await ownerSetSnackticPoster(a.userId, !a.allowed); await loadPosters(); }, a.allowed ? 'Removed.' : 'Added.')}>{a.allowed ? 'Can post' : 'Allow'}</Button>
          </div>
        ))}
        <TextField label="Snacktic bio" value={bio} onChange={(e) => setBio(e.target.value)} hint="Shown on the Snacktic profile. 200 letters at most." />
        <label className="text-secondary" htmlFor="sp-banner">Banner colour</label>
        <select id="sp-banner" value={banner} onChange={(e) => setBanner(e.target.value)}>
          {BANNERS.map((b) => <option key={b.key} value={b.key}>{b.name}</option>)}
        </select>
        <Button onClick={() => void run(() => ownerSetSnackticProfile(bio, banner), 'Profile saved.')}>Save profile</Button>
      </Card>
      <Card>
        <h2>Who can schedule posts</h2>
        <p className="text-secondary">These accounts get a clock button in the post window. They can line up many posts, each for its own day and time, and see or cancel what is waiting. You can always schedule. Scheduled posts go out when the first student opens the Feed after the time.</p>
        {schedulers.length === 0 && <p className="text-secondary">Nobody yet.</p>}
        {schedulers.map((u) => (
          <div key={u.username} className="sp-poster">
            <span>{u.username}</span>
            <Button variant="secondary" onClick={() => void run(async () => { await ownerSetScheduler(u.username, false); await loadSchedulers(); }, 'Removed.')}>Remove</Button>
          </div>
        ))}
        <TextField label="Add an account by username" value={schedName} onChange={(e) => setSchedName(e.target.value)} autoComplete="off" />
        <Button disabled={schedName.trim().length < 2} onClick={() => void run(async () => { await ownerSetScheduler(schedName, true); setSchedName(''); await loadSchedulers(); }, 'Added.')}>Allow scheduling</Button>
      </Card>
      <Card>
        <h2>Old Billboard posts</h2>
        <p className="text-secondary">The old Billboard posts were copied into the Feed. This removes all of them at once and gives back any points students gave them. It cannot be undone. Posts you delete one by one below.</p>
        <Button variant="secondary" onClick={() => { if (window.confirm('Remove every old Billboard post from the Feed?')) void run(async () => { const n = await ownerDeleteBillboardPosts(); setMessage(`Removed ${n} old posts.`); }, 'Done.'); }}>Remove all old Billboard posts</Button>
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
          {!p.deleted && <Button variant="secondary" onClick={() => { if (window.confirm('Delete this post?')) void run(() => deleteSpreadPost(p.id), 'Post deleted.'); }}>Delete post</Button>}
          <Button onClick={() => void run(() => ownerSpreadBoost(p.id, Number(total[p.id]) || 0, Number(days[p.id]) || 3), 'Boost set. 0 removes it.')}>Set boost</Button>
        </Card>
      ))}
    </div>
  );
}
