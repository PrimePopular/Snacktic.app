import { useCallback, useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { ownerAnalytics, ownerFindAccount, ownerGetPageX, ownerSetMeter, ownerSetPageX, ownerSetRewardPageX } from '../../features/page-x/pageXService';
import type { PageXAccount, PageXAnalytics, PageXSettings } from '../../features/page-x/pageXService';
import { requestPageXPreview } from '../../features/page-x';
import { adminListRewards, listRewardCategories } from '../../features/points';
import type { Reward, RewardCategory } from '../../features/points';
import { Button, CheckboxField, Loading, TextField } from '../../shared/components';

const KIND_NAMES: Record<string, string> = {
  login: 'Opens Snacktic on a new day',
  event: 'Opens an event',
  game: 'Plays a game',
  reward_view: 'Looks at a reward',
  reward_buy: 'Buys a reward',
  time: 'Time on Snacktic (every 5 minutes)',
};

/**
 * Page X, owner only: the invisible meter's rules, analytics, a test account's meter and a preview. Which rewards are in Page X
 * is set on each reward (Rewards and orders, "Available for Page X").
 */
export function PageXAdminPage() {
  const [settings, setSettings] = useState<PageXSettings | null>(null);
  const [stats, setStats] = useState<PageXAnalytics | null>(null);
  const [days, setDays] = useState('30');
  const [name, setName] = useState('');
  const [account, setAccount] = useState<PageXAccount | null>(null);
  const [meter, setMeter] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [rewards, setRewards] = useState<Reward[]>([]);
  const [cats, setCats] = useState<RewardCategory[]>([]);
  const [rewardFind, setRewardFind] = useState('');

  const load = useCallback(async () => {
    try {
      setSettings(await ownerGetPageX());
      setStats(await ownerAnalytics(Math.max(1, Number(days) || 30)));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong.');
    }
  }, [days]);
  useEffect(() => { void load(); }, [load]);
  useEffect(() => {
    void adminListRewards().then(setRewards).catch(() => undefined);
    void listRewardCategories().then(setCats).catch(() => undefined);
  }, []);

  async function togglePageX(r: Reward, on: boolean) {
    setError(null);
    setRewards((list) => list.map((x) => (x.id === r.id ? { ...x, pageX: on } : x)));
    try {
      await ownerSetRewardPageX(r.id, on);
    } catch (err) {
      setRewards((list) => list.map((x) => (x.id === r.id ? { ...x, pageX: !on } : x)));
      setError(err instanceof Error ? err.message : 'Something went wrong.');
    }
  }

  async function run(action: () => Promise<string>) {
    setError(null);
    setMessage(null);
    setBusy(true);
    try {
      setMessage(await action());
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong.');
    }
    setBusy(false);
  }

  function save(event: FormEvent) {
    event.preventDefault();
    if (!settings) return;
    const whole = (n: number) => Number.isInteger(n) && n >= 0;
    if (!whole(settings.target) || settings.target < 10) return setError('The meter target must be a whole number, 10 or more.');
    if (!whole(settings.returnHours) || settings.returnHours < 1) return setError('The icon return time must be at least 1 hour.');
    if (settings.rules.some((r) => !whole(r.points) || !whole(r.dailyMax))) return setError('Every number must be a whole number, 0 or more.');
    void run(async () => { await ownerSetPageX(settings); return 'Saved.'; });
  }

  async function find(event: FormEvent) {
    event.preventDefault();
    setError(null);
    try {
      const found = await ownerFindAccount(name);
      setAccount(found);
      setMeter(found ? String(found.points) : '');
      if (!found) setError('No account with that nickname.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong.');
    }
  }

  if (!settings) return error ? <p className="form-error" role="alert">{error}</p> : <Loading label="Loading Page X" />;

  return (
    <div className="sec">
      <h2>Page X</h2>
      <p className="text-secondary">A surprise half-price market. The meter is invisible to students. Pick the rewards on each reward's form ("Available for Page X").</p>
      {error && <p className="form-error" role="alert">{error}</p>}
      {message && <p className="form-notice" role="status">{message}</p>}

      <h3>Numbers (last {days} days)</h3>
      {stats && (
        <ul className="sec-list">
          <li className="sec-item">Meters started: {stats.metersStarted} · full now: {stats.metersFull}</li>
          <li className="sec-item">Icon shown: {stats.shown} · market opened: {stats.opened} · bought: {stats.bought}</li>
          <li className="sec-item">Points spent through Page X: {stats.pointsSpent} · rewards offered: {stats.offered}</li>
          {stats.topRewards.map((r) => (<li key={r.name} className="sec-item">{r.name}: {r.count} bought</li>))}
        </ul>
      )}
      <TextField label="Days to look back" type="number" inputMode="numeric" min={1} value={days} onChange={(e) => setDays(e.target.value)} />

      <h3>Items in Page X</h3>
      <p className="text-secondary">Tick the rewards to sell at half price in Page X. New-member offers cannot be here (they are already special), and sold out or switched off rewards will not show to students.</p>
      <TextField label="Find a reward" value={rewardFind} onChange={(e) => setRewardFind(e.target.value)} />
      {(() => {
        const needle = rewardFind.trim().toLowerCase();
        const visible = rewards.filter((r) => !needle || r.name.toLowerCase().includes(needle));
        const groups = [...cats.map((c) => ({ id: c.id as string | null, name: c.name })), { id: null as string | null, name: 'No category' }]
          .map((g) => ({ ...g, items: visible.filter((r) => (r.categoryId ?? null) === g.id) }))
          .filter((g) => g.items.length > 0);
        if (groups.length === 0) return <p className="text-secondary">No rewards found.</p>;
        return groups.map((g) => (
          <details key={g.id ?? 'none'} className="form-more" open={needle !== ''}>
            <summary>{g.name} · {g.items.filter((r) => r.pageX).length} of {g.items.length} in Page X</summary>
            <div className="form-more__body">
              {g.items.map((r) => (
                <CheckboxField key={r.id} checked={r.pageX} disabled={r.isBonus} onChange={(e) => void togglePageX(r, e.target.checked)}>
                  {r.name} · {r.costPoints.toLocaleString()} points
                  {r.isBonus ? ' (new-member offer: not allowed)' : !r.active ? ' (switched off)' : r.stock === 0 ? ' (sold out)' : ''}
                </CheckboxField>
              ))}
            </div>
          </details>
        ));
      })()}

      <h3>Rules</h3>
      <form className="ann__form" onSubmit={save} noValidate>
        <CheckboxField checked={settings.enabled} onChange={(e) => setSettings({ ...settings, enabled: e.target.checked })}>Page X is on</CheckboxField>
        <TextField label="Meter target (full at)" type="number" inputMode="numeric" min={10} value={String(settings.target)} onChange={(e) => setSettings({ ...settings, target: Number(e.target.value) })} />
        <TextField label="If missed, the icon can return after (hours)" type="number" inputMode="numeric" min={1} value={String(settings.returnHours)} onChange={(e) => setSettings({ ...settings, returnHours: Number(e.target.value) })} />
        {settings.rules.map((rule, i) => (
          <div key={rule.kind}>
            <strong>{KIND_NAMES[rule.kind] ?? rule.kind}</strong>
            <TextField label="Adds" type="number" inputMode="numeric" min={0} value={String(rule.points)} onChange={(e) => setSettings({ ...settings, rules: settings.rules.map((r, j) => (j === i ? { ...r, points: Number(e.target.value) } : r)) })} />
            <TextField label="Most per day" type="number" inputMode="numeric" min={0} value={String(rule.dailyMax)} onChange={(e) => setSettings({ ...settings, rules: settings.rules.map((r, j) => (j === i ? { ...r, dailyMax: Number(e.target.value) } : r)) })} />
          </div>
        ))}
        <Button type="submit" disabled={busy}>Save rules</Button>
      </form>

      <h3>Test</h3>
      <p className="text-secondary">The test button shows the icon on your screen only. It changes no meter and gives no points, and nothing can be bought in it.</p>
      <Button variant="secondary" onClick={() => requestPageXPreview()}>Show the icon to me</Button>

      <h3>Test account meter</h3>
      <form className="ann__form" onSubmit={(e) => void find(e)}>
        <TextField label="Nickname" value={name} onChange={(e) => setName(e.target.value)} />
        <Button type="submit" variant="secondary">Find</Button>
      </form>
      {account && (
        <div className="ann__form">
          <p><strong>{account.username}</strong>: {account.points} of {account.target}{account.isNew ? ' (a new member: never sees Page X)' : ''}</p>
          <TextField label={`Set the meter (0 to ${account.target})`} type="number" inputMode="numeric" min={0} max={account.target} value={meter} onChange={(e) => setMeter(e.target.value)} />
          <Button disabled={busy} onClick={() => void run(async () => { await ownerSetMeter(account.userId, Number(meter)); setAccount({ ...account, points: Number(meter) }); return 'Meter set. It gives no points.'; })}>Set meter</Button>
        </div>
      )}
    </div>
  );
}
