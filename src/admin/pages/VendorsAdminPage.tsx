import { useCallback, useEffect, useState } from 'react';
import { listAllAds } from '../../features/ads';
import type { Ad } from '../../features/ads';
import { adminListRewards } from '../../features/points';
import type { Reward } from '../../features/points';
import { ownerDeliveryProblems, ownerEndRequests, ownerMakeVendor, ownerRemoveVendor, ownerResolveEndRequest, ownerSetAdVendor, ownerSetRewardVendor, ownerVendors } from '../../features/vendors';
import type { DeliveryProblem, EndRequest, OwnerVendor } from '../../features/vendors';
import { Button, Card, Loading, SelectField, TextField } from '../../shared/components';
import { supabase } from '../../services/database';

interface Pick { username: string; fullName: string; email: string }

const dayFmt = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short' });

/**
 * Owner only. Make a vendor, link their ad, and link a reward you made in the Rewards tab (the store stays yours).
 * A linked reward is bought with points; the student gets a code and the vendor checks it on their own screen.
 */
export function VendorsAdminPage() {
  const [vendors, setVendors] = useState<OwnerVendor[] | null>(null);
  const [ads, setAds] = useState<Ad[]>([]);
  const [rewards, setRewards] = useState<Reward[]>([]);
  const [requests, setRequests] = useState<EndRequest[]>([]);
  const [problems, setProblems] = useState<DeliveryProblem[]>([]);
  useEffect(() => { ownerDeliveryProblems().then(setProblems, () => setProblems([])); }, []);
  const [email, setEmail] = useState('');
  const [business, setBusiness] = useState('');
  const [whatsapp, setWhatsapp] = useState('');
  const [days, setDays] = useState('30');
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [people, setPeople] = useState<Pick[]>([]);
  const [find, setFind] = useState('');
  useEffect(() => {
    if (!supabase) return;
    void supabase.rpc('admin_list_students').then(({ data }) => {
      setPeople(((data ?? []) as { username: string; full_name: string | null; email: string }[]).map((r) => ({ username: r.username, fullName: r.full_name ?? '', email: r.email })));
    });
  }, []);
  const needle = find.trim().toLowerCase();
  const matches = needle.length < 2 ? [] : people.filter((x) => `${x.username} ${x.fullName} ${x.email}`.toLowerCase().includes(needle)).slice(0, 6);

  const load = useCallback(async () => {
    try {
      const [v, a, r, q] = await Promise.all([ownerVendors(), listAllAds(), adminListRewards().catch(() => [] as Reward[]), ownerEndRequests().catch(() => [] as EndRequest[])]);
      setVendors(v);
      setAds(a);
      setRewards(r);
      setRequests(q);
    } catch (e) {
      setVendors([]);
      setMessage(`${e instanceof Error ? e.message : 'Could not load vendors.'} Have supabase/073 and 075 been run?`);
    }
  }, []);
  useEffect(() => { void load(); }, [load]);

  async function run(fn: () => Promise<unknown>, done: string) {
    setBusy(true);
    setMessage(null);
    try { await fn(); setMessage(done); await load(); } catch (e) { setMessage(e instanceof Error ? e.message : 'Something went wrong.'); } finally { setBusy(false); }
  }

  if (vendors === null) return <Loading label="Loading vendors" />;
  const adsTaken = new Set(vendors.flatMap((v) => v.ads.map((a) => a.id)));
  const rewardsTaken = new Set(vendors.flatMap((v) => v.rewards.map((r) => r.id)));
  const freeAds = ads.filter((a) => !adsTaken.has(a.id));
  const freeRewards = rewards.filter((r) => r.active && !rewardsTaken.has(r.id));

  return (
    <section aria-labelledby="vendors-heading" className="badges-admin">
      <div>
        <h1 id="vendors-heading">Vendors</h1>
        <p className="text-secondary">Make an existing account a vendor, link their free advert, and link the reward they give students. Team accounts cannot be vendors: use a separate account.</p>
      </div>

      {requests.length > 0 && (
        <Card>
          <h2>Vendors asking to end a reward</h2>
          {requests.map((q) => (
            <div key={q.requestId}>
              <p><strong>{q.business}</strong> wants to end <strong>{q.reward}</strong>{q.liveUntil ? ` (agreed until ${dayFmt.format(new Date(q.liveUntil))})` : ''}.</p>
              <p className="text-secondary text-small">Reason: {q.reason}</p>
              <Button disabled={busy} onClick={() => void run(() => ownerResolveEndRequest(q.requestId, true), 'Reward ended.')}>Allow it to end</Button>
              <Button variant="secondary" disabled={busy} onClick={() => void run(() => ownerResolveEndRequest(q.requestId, false), 'Request declined. It stays up.')}>Keep it up</Button>
            </div>
          ))}
        </Card>
      )}

      {problems.length > 0 && (
        <Card>
          <h2>Students who say they did not get their item</h2>
          {problems.map((p) => (
            <p key={p.code} className="text-small"><strong>{p.username}</strong> · {p.reward} · {p.business}{p.whatsapp ? ` (${p.whatsapp})` : ''} · code {p.code} · reported {dayFmt.format(new Date(p.problemAt))}</p>
          ))}
        </Card>
      )}

      <Card>
        <h2>Add a vendor</h2>
        <TextField label="Find a student (nickname, name or email)" value={find} onChange={(e) => setFind(e.target.value)} autoComplete="off" />
        {matches.map((x) => (
          <button key={x.email} type="button" className="pf-btn" onClick={() => { setEmail(x.email); setFind(''); }}>{x.username}{x.fullName ? ` · ${x.fullName}` : ''} · {x.email}</button>
        ))}
        <TextField label="Their account email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="off" />
        <TextField label="Business name" value={business} onChange={(e) => setBusiness(e.target.value)} />
        <TextField label="Business WhatsApp (students message this number)" value={whatsapp} onChange={(e) => setWhatsapp(e.target.value)} />
        <Button disabled={busy || !email.trim() || !business.trim()} onClick={() => void run(async () => { await ownerMakeVendor(email, business, whatsapp); setEmail(''); setBusiness(''); setWhatsapp(''); }, 'Vendor added. They see the vendor screen the next time they open the app.')}>Make vendor</Button>
      </Card>
      {message && <p role="status" className="text-secondary">{message}</p>}

      {vendors.map((v) => (
        <Card key={v.userId}>
          <h2>{v.business}</h2>
          <p className="text-secondary text-small">{v.username} · {v.email}{v.whatsapp ? ` · ${v.whatsapp}` : ' · no WhatsApp number yet'} · {v.termsAccepted ? 'terms accepted' : 'has not accepted the terms yet'}</p>

          <h3>Free advert</h3>
          {v.ads.length === 0 ? <p className="text-secondary text-small">No ad linked yet.</p> : (
            <ul className="badges-admin__list">
              {v.ads.map((a) => (
                <li key={a.id}><span>{a.title}</span><Button variant="secondary" disabled={busy} onClick={() => void run(() => ownerSetAdVendor(a.id, null), 'Ad unlinked.')}>Unlink</Button></li>
              ))}
            </ul>
          )}
          {freeAds.length > 0 && (
            <SelectField label="Link an ad" value="" onChange={(e) => { const id = e.target.value; if (id) void run(() => ownerSetAdVendor(id, v.userId), 'Ad linked.'); }}>
              <option value="">Choose an ad…</option>
              {freeAds.map((a) => <option key={a.id} value={a.id}>{a.title}</option>)}
            </SelectField>
          )}

          <h3>Reward for students</h3>
          {v.rewards.length === 0 ? <p className="text-secondary text-small">No reward linked yet. Make it in the Rewards tab first (picture, description, points price, stock, limit per person), then link it here.</p> : (
            <ul className="badges-admin__list">
              {v.rewards.map((r) => (
                <li key={r.id}>
                  <span>{r.title}{r.active ? '' : ' (ended)'}{r.liveUntil && r.active ? ` · must stay up until ${dayFmt.format(new Date(r.liveUntil))}` : ''}</span>
                  <Button variant="secondary" disabled={busy} onClick={() => void run(() => ownerSetRewardVendor(r.id, null, 0), 'Reward unlinked. It is a normal reward again.')}>Unlink</Button>
                </li>
              ))}
            </ul>
          )}
          {freeRewards.length > 0 && (
            <>
              <TextField label="It must stay up for how many days" inputMode="numeric" value={days} onChange={(e) => setDays(e.target.value.replace(/\D/g, ''))} />
              <SelectField label="Link a reward" value="" onChange={(e) => { const id = e.target.value; if (id) void run(() => ownerSetRewardVendor(id, v.userId, Number(days) || 30), 'Reward linked. Students now get a voucher code when they buy it.'); }}>
                <option value="">Choose a reward…</option>
                {freeRewards.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
              </SelectField>
            </>
          )}
          <Button variant="secondary" disabled={busy} onClick={() => { if (window.confirm(`Remove ${v.business} as a vendor? Their account becomes a normal student account.`)) void run(() => ownerRemoveVendor(v.userId), 'Vendor removed.'); }}>Remove vendor</Button>
        </Card>
      ))}
    </section>
  );
}
