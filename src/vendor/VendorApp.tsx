import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '../features/authentication';
import { acceptVendorTerms, checkVoucher, getMyVendor, getVendorAdDaily, getVendorAds, getDeliverySummary, markDelivered, redeemVoucher, requestEndReward, getVendorRewards } from '../features/vendors';
import type { CheckedVoucher, DeliverySummary, MyVendor, VendorAd, VendorDay, VendorReward } from '../features/vendors';
import { listUpcomingEvents } from '../features/events';
import type { EventItem } from '../features/events';
import MyEventsPage from '../pages/events/MyEventsPage';
import { imageUrl, listSpread } from '../features/spread';
import type { SpreadPost } from '../features/spread';
import { submitFeedback } from '../features/support/supportService';
import { Button, Card, EmptyState, Loading, SelectField, TextField } from '../shared/components';
import './vendor.css';

const RANGES = [{ days: 7, label: '7 days' }, { days: 30, label: '30 days' }, { days: 90, label: '90 days' }];
const n = (v: number) => v.toLocaleString();
const dayFmt = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short' });

function Terms({ onAccept, readOnly = false }: { onAccept: () => void; readOnly?: boolean }) {
  const [busy, setBusy] = useState(false);
  return (
    <Card className="vendor__terms">
      <h2>{readOnly ? 'Our agreement' : 'Partnership terms'}</h2>
      <ul>
        <li>Snacktic lists your reward in its store and students buy it with Crumb Points. Students then pay you directly, at the discount we agreed. Snacktic never handles the money.</li>
        <li>You honour every real voucher that has not been used, and you check each code on this screen.</li>
        <li>In return for your reward, Snacktic runs your ad for the agreed time (usually 30 days).</li>
        <li>If your item is sold, or is about to be, before students have bought it through Snacktic, tell the Snacktic team beforehand. We can then swap it for another item or take it out of the store.</li>
        <li>If you refuse an agreed discount or do not deliver, you can be removed from the program.</li>
      </ul>
      {!readOnly && <Button disabled={busy} onClick={() => { setBusy(true); onAccept(); }}>I agree</Button>}
    </Card>
  );
}

function VoucherDesk({ onChanged }: { onChanged: () => void }) {
  const [code, setCode] = useState('');
  const [found, setFound] = useState<CheckedVoucher | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function look() {
    setBusy(true); setMessage(null); setFound(null);
    try { setFound(await checkVoucher(code)); } catch (e) { setMessage(e instanceof Error ? e.message : 'Could not check that code.'); } finally { setBusy(false); }
  }
  async function use() {
    if (!found) return;
    setBusy(true);
    try { await redeemVoucher(found.code); setFound(await checkVoucher(found.code)); setMessage('Marked as used.'); onChanged(); } catch (e) { setMessage(e instanceof Error ? e.message : 'Could not mark it used.'); } finally { setBusy(false); }
  }
  const [handed, setHanded] = useState(false);
  /** One step for the vendor: "I have handed over the item" marks the voucher used and delivered. The student is then asked to confirm. */
  async function deliver() {
    if (!found) return;
    setBusy(true);
    try {
      if (found.status === 'valid') await redeemVoucher(found.code);
      await markDelivered(found.code);
      setFound(await checkVoucher(found.code)); setHanded(false); setMessage('Saved. The student will be asked to confirm they got it.'); onChanged();
    } catch (e) { setMessage(e instanceof Error ? e.message : 'Could not save that.'); } finally { setBusy(false); }
  }
  return (
    <Card className="vendor__desk">
      <h2>Student at your door?</h2>
      <p className="text-secondary text-small">Type the code they show you, like SNK-ABC234.</p>
      <form className="vd-code" onSubmit={(e) => { e.preventDefault(); if (!busy && code.trim().length >= 4) void look(); }}>
        <TextField label="Voucher code" value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} autoComplete="off" autoCapitalize="characters" />
        <Button type="submit" busy={busy} disabled={code.trim().length < 4}>Check</Button>
      </form>
      {message && <p role="status" className="text-secondary">{message}</p>}
      {found && (
        <div className={`vendor__found vendor__found--${found.status}`}>
          <strong>{found.status === 'valid' ? 'Valid voucher' : found.status === 'used' ? 'Used, not delivered yet' : found.status === 'delivered' ? 'Delivered' : 'Expired'}</strong>
          <span>{found.title}</span>
          <span className="text-secondary text-small">For {found.username}</span>
          {(found.status === 'valid' || found.status === 'used') && (
            <>
              <label className="vd-check"><input type="checkbox" checked={handed} onChange={(e) => setHanded(e.target.checked)} /> Yes, I have delivered this item</label>
              <Button disabled={busy || !handed} onClick={() => void deliver()}>Save delivery</Button>
              {found.status === 'valid' && <button type="button" className="link-button" disabled={busy} onClick={() => void use()}>Only mark the code as used (not handed over yet)</button>}
            </>
          )}
          {found.status === 'delivered' && <span className="text-secondary text-small">Delivered. The student will confirm that they got it.</span>}
        </div>
      )}
    </Card>
  );
}

function MyRewards({ rewards, summary, onChanged }: { rewards: VendorReward[]; summary: DeliverySummary[]; onChanged: () => void }) {
  const [asking, setAsking] = useState<string | null>(null);
  const [reason, setReason] = useState('');
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  if (rewards.length === 0) return null;
  async function send(id: string) {
    setBusy(true); setMessage(null);
    try {
      const r = await requestEndReward(id, reason);
      setMessage(r === 'ended' ? 'That reward has ended.' : 'Request sent. The Snacktic team will reply.');
      setAsking(null); setReason(''); onChanged();
    } catch (e) { setMessage(e instanceof Error ? e.message : 'Could not send that.'); } finally { setBusy(false); }
  }
  return (
    <Card>
      <h2>My rewards</h2>
      <p className="text-secondary text-small">Rewards Snacktic shows in its store for you. Students buy them with points, then send you their code.</p>
      <ul className="vendor__offers">
        {rewards.map((r) => (
          <li key={r.rewardId}>
            <strong>{r.title}</strong>
            <span className="text-secondary text-small">
              {r.bought} bought · {r.used} used{r.stock !== null ? ` · ${r.stock} left` : ''}{r.active ? '' : ' · ended'}
              {r.active && r.liveUntil ? ` · stays up until ${dayFmt.format(new Date(r.liveUntil))}` : ''}
            </span>
            {(() => { const d = summary.find((x) => x.rewardId === r.rewardId); return d && (d.waiting + d.delivered + d.confirmed + d.problems > 0) ? <span className="text-small">{d.waiting > 0 ? `${d.waiting} waiting to be handed over · ` : ''}{d.delivered} delivered · {d.confirmed} confirmed by students{d.problems > 0 ? ` · ${d.problems} reported as not received` : ''}</span> : null; })()}
            {r.active && !r.endRequested && asking !== r.rewardId && <Button variant="secondary" onClick={() => setAsking(r.rewardId)}>Ask to end this reward</Button>}
            {r.endRequested && <span className="text-secondary text-small">You asked to end this. Waiting for the Snacktic team.</span>}
            {asking === r.rewardId && (
              <div className="vendor__ask">
                <TextField label="Why does it need to end?" value={reason} onChange={(e) => setReason(e.target.value)} />
                <Button disabled={busy || reason.trim().length < 5} onClick={() => void send(r.rewardId)}>Send</Button>
                <Button variant="secondary" onClick={() => setAsking(null)}>Cancel</Button>
              </div>
            )}
          </li>
        ))}
      </ul>
      {message && <p role="status" className="text-secondary">{message}</p>}
    </Card>
  );
}

function AdCard({ ad, days }: { ad: VendorAd; days: number }) {
  const [daily, setDaily] = useState<VendorDay[] | null>(null);
  useEffect(() => {
    let alive = true;
    getVendorAdDaily(ad.id, days).then((d) => alive && setDaily(d), () => alive && setDaily([]));
    return () => { alive = false; };
  }, [ad.id, days]);
  const peak = Math.max(1, ...(daily ?? []).map((d) => d.views));
  return (
    <section className="vd-ad">
      <h3>{ad.title}</h3>
      <p className="vd-caption">
        {ad.published ? (ad.endsAt ? `Running until ${dayFmt.format(new Date(ad.endsAt))}` : 'Running') : 'Not showing right now'}
      </p>
      <p className="vd-adline"><strong>{n(ad.impressions)}</strong> views · <strong>{n(ad.reach)}</strong> people · <strong>{n(ad.clicks)}</strong> taps · <strong>{ad.ctr}%</strong> tap rate</p>
      {daily && daily.length > 0 && (
        <div className="vendor__chart" role="img" aria-label="Views each day">
          {daily.map((d) => <span key={d.day} title={`${dayFmt.format(new Date(d.day))}: ${d.views} views`} style={{ height: `${Math.max(6, (d.views / peak) * 100)}%` }} />)}
        </div>
      )}
    </section>
  );
}

type Tab = 'overview' | 'vouchers' | 'ads' | 'explore' | 'help';
type Look = 'home' | 'events';
const NAV: [Tab, string, string][] = [
  ['overview', 'Overview', 'M3 11l9-8 9 8v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z'],
  ['vouchers', 'Vouchers', 'M3 8a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v2a2 2 0 0 0 0 4v2a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-2a2 2 0 0 0 0-4zM14 6v12'],
  ['ads', 'My ads', 'M4 20V10M10 20V4M16 20v-7M22 20H2'],
  ['explore', 'Explore', 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM15.5 8.5l-2 5-5 2 2-5z'],
  ['help', 'Help', 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM9.5 9.500a2.500 2.500 0 1 1 3.500 2.300c-.7.4-1 1-1 1.700M12 17h.01'],
];
/** The optional sections a vendor can switch on or off for themselves (kept on this phone). */
type Shown = { home: boolean; events: boolean };
const SHOWN_KEY = 'snacktic.vendor.shown';
function loadShown(): Shown {
  try { const v = JSON.parse(localStorage.getItem(SHOWN_KEY) ?? '{}') as Partial<Shown>; return { home: v.home !== false, events: v.events !== false }; } catch { return { home: true, events: true }; }
}
const ago = (iso: string): string => { const m = Math.max(1, Math.round((Date.now() - new Date(iso).getTime()) / 60000)); return m < 60 ? `${m}m` : m < 1440 ? `${Math.round(m / 60)}h` : `${Math.round(m / 1440)}d`; };

function Stat({ value, label, sub = '', tone = '' }: { value: string; label: string; sub?: string; tone?: string }) {
  return <div className={`vd-stat ${tone}`}><strong>{value}</strong><span>{label}</span>{sub && <em>{sub}</em>}</div>;
}

function Overview({ ads, rewards, summary, go, days, onChanged }: { ads: VendorAd[] | null; rewards: VendorReward[]; summary: DeliverySummary[]; go: (t: Tab) => void; days: number; onChanged: () => void }) {
  const sum = (f: (a: VendorAd) => number) => (ads ?? []).reduce((t, a) => t + f(a), 0);
  const bought = rewards.reduce((t, r) => t + r.bought, 0);
  const waiting = summary.reduce((t, d) => t + d.waiting, 0);
  const problems = summary.reduce((t, d) => t + d.problems, 0);
  const confirmed = summary.reduce((t, d) => t + d.confirmed, 0);
  const views = sum((a) => a.impressions);
  const taps = sum((a) => a.clicks);
  const best = [...(ads ?? [])].sort((a, b) => b.impressions - a.impressions)[0];
  return (
    <>
      <VoucherDesk onChanged={onChanged} />
      {(waiting > 0 || problems > 0) && (
        <section className="vd-todo" aria-label="Needs your attention">
          {waiting > 0 && <button type="button" onClick={() => go('vouchers')}><strong>{waiting}</strong><span>{waiting === 1 ? 'student is waiting for their item' : 'students are waiting for their items'}</span></button>}
          {problems > 0 && <button type="button" className="vd-todo--bad" onClick={() => go('vouchers')}><strong>{problems}</strong><span>{problems === 1 ? 'student says they did not get their item' : 'students say they did not get their items'}</span></button>}
        </section>
      )}
      <section aria-label="Your numbers">
        <p className="vd-caption">Last {days} days</p>
        <div className="vd-stats">
          <Stat value={ads ? n(views) : '…'} label="ad views" sub={ads ? `${n(sum((a) => a.reach))} people reached` : ''} />
          <Stat value={ads ? n(taps) : '…'} label="taps on your ads" sub={ads && views > 0 ? `${((taps / views) * 100).toFixed(1)}% of views` : ''} />
          <Stat value={n(bought)} label="vouchers sold" sub={waiting > 0 ? `${waiting} waiting for delivery` : 'none waiting'} />
          <Stat value={n(confirmed)} label="deliveries confirmed" sub={bought > 0 ? `of ${n(bought)} sold` : ''} />
        </div>
      </section>
      {best && (
        <button type="button" className="vd-row" onClick={() => go('ads')}>
          <span><small>Your best ad</small><strong>{best.title}</strong><span className="text-secondary text-small">{n(best.impressions)} views, {n(best.clicks)} taps</span></span>
          <span aria-hidden="true">›</span>
        </button>
      )}
      <p className="text-secondary text-small vd-foot">Hand the item over soon after the code is shown. Students who get it fast confirm fast, and that builds trust in your offers.</p>
    </>
  );
}

/** Home and Events in one place; the vendor picks which of the two they want (Help > What do you want to see?). */
function Explore({ shown }: { shown: Shown }) {
  const options: [Look, string][] = [...(shown.home ? [['home', 'Home'] as [Look, string]] : []), ...(shown.events ? [['events', 'Events'] as [Look, string]] : [])];
  const [look, setLook] = useState<Look>(options[0]?.[0] ?? 'home');
  const active = options.some(([k]) => k === look) ? look : options[0]?.[0];
  if (!active) return <EmptyState title="Nothing switched on">Turn Home or Events on in Help, under "What do you want to see?".</EmptyState>;
  return (
    <>
      {options.length > 1 && (
        <div className="vd-seg" role="tablist" aria-label="Explore">
          {options.map(([k, label]) => <button key={k} type="button" role="tab" aria-selected={active === k} onClick={() => setLook(k)}>{label}</button>)}
        </div>
      )}
      {active === 'home' ? <VendorHome /> : <VendorEvents />}
    </>
  );
}

function VendorHome() {
  const [posts, setPosts] = useState<SpreadPost[] | null>(null);
  const [more, setMore] = useState(true);
  const [busy, setBusy] = useState(false);
  const load = useCallback(async (before?: string) => {
    setBusy(true);
    try {
      const next = await listSpread(before, false);
      setPosts((cur) => [...(before ? cur ?? [] : []), ...next]);
      setMore(next.length >= 10);
    } catch { setPosts((cur) => cur ?? []); setMore(false); }
    setBusy(false);
  }, []);
  useEffect(() => { void load(); }, [load]);
  if (posts === null) return <Loading label="Loading the feed" />;
  if (posts.length === 0) return <EmptyState title="Nothing here yet">Posts from students show here.</EmptyState>;
  return (
    <>
      <p className="text-secondary text-small">What students are talking about on Snacktic.</p>
      <ul className="vd-feed">
        {posts.map((p) => (
          <li key={p.id} className="vd-post">
            <div className="vd-post__who"><span className="vd-post__dot">{p.avatarUrl ? <img src={p.avatarUrl} alt="" loading="lazy" /> : p.username.charAt(0).toUpperCase()}</span><strong>{p.official ? 'Snacktic' : p.username}</strong><span className="text-secondary text-small">{ago(p.createdAt)}</span></div>
            {p.body && <p>{p.body}</p>}
            {p.images.length > 0 && <div className="vd-post__pics">{p.images.slice(0, 4).map((x) => <img key={x} src={imageUrl(x)} alt="" loading="lazy" />)}</div>}
          </li>
        ))}
      </ul>
      {more && <Button variant="secondary" disabled={busy} onClick={() => void load(posts[posts.length - 1]?.createdAt)}>{busy ? 'Loading…' : 'Show older posts'}</Button>}
    </>
  );
}

const whenFmt = new Intl.DateTimeFormat(undefined, { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });

function VendorEvents() {
  const [events, setEvents] = useState<EventItem[] | null>(null);
  const [adding, setAdding] = useState(false);
  useEffect(() => { listUpcomingEvents().then(setEvents, () => setEvents([])); }, []);
  if (adding) return <><Button variant="secondary" onClick={() => setAdding(false)}>Back to events</Button><MyEventsPage /></>;
  return (
    <>
      <Card>
        <h2>Have an event?</h2>
        <p className="text-secondary">Post it here. The Snacktic team checks it, then students see it on Discover.</p>
        <Button onClick={() => setAdding(true)}>Post an event</Button>
      </Card>
      {events === null && <Loading label="Loading events" />}
      {events && events.length === 0 && <EmptyState title="No events yet">Upcoming events show here.</EmptyState>}
      <ul className="vd-feed">
        {events?.map((e) => (
          <li key={e.id} className="vd-post">
            <strong>{e.name}</strong>
            <span className="text-secondary text-small">{whenFmt.format(new Date(e.startsAt))}{e.locationText ? ` · ${e.locationText}` : ''}</span>
          </li>
        ))}
      </ul>
    </>
  );
}

const PLACES = ['Home feed', 'Discover', 'Games', 'Events', 'Rewards store'];
function AdRequest({ vendor }: { vendor: MyVendor }) {
  const [where, setWhere] = useState(PLACES[0]);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);
  async function send() {
    setBusy(true); setNote(null);
    try {
      await submitFeedback({ category: 'feature', title: `Ad request: ${where}`.slice(0, 150), description: `From vendor "${vendor.business}".\nWhere: ${where}\n\n${text.trim()}`, expected: '', actual: '', contact: vendor.business, screenshotPath: null });
      setNote({ ok: true, text: 'Sent. The Snacktic team will reply.' }); setText('');
    } catch (e) { setNote({ ok: false, text: e instanceof Error ? e.message : 'Could not send that.' }); }
    setBusy(false);
  }
  return (
    <section className="vd-ask">
      <h2>Want your ad somewhere else?</h2>
      <p className="text-secondary">Tell us where, and what it is for.</p>
      <SelectField label="Where" value={where} onChange={(e) => setWhere(e.target.value)}>{PLACES.map((p) => <option key={p}>{p}</option>)}</SelectField>
      <label className="field"><span className="field__label">What should the ad say?</span><textarea rows={3} value={text} onChange={(e) => setText(e.target.value)} maxLength={1000} /></label>
      <Button disabled={busy || text.trim().length < 10} onClick={() => void send()}>{busy ? 'Sending…' : 'Send request'}</Button>
      {note && <p role={note.ok ? 'status' : 'alert'} className={note.ok ? 'text-secondary' : 'form-error'}>{note.text}</p>}
    </section>
  );
}

function Help({ vendor, shown, onShown }: { vendor: MyVendor; shown: Shown; onShown: (s: Shown) => void }) {
  const [title, setTitle] = useState('');
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);
  async function send() {
    setBusy(true); setNote(null);
    try {
      await submitFeedback({ category: 'feature', title: `Vendor request: ${title.trim()}`.slice(0, 150), description: `From vendor "${vendor.business}".\n\n${text.trim()}`, expected: '', actual: '', contact: vendor.business, screenshotPath: null });
      setNote({ ok: true, text: 'Sent. The Snacktic team will read it.' }); setTitle(''); setText('');
    } catch (e) { setNote({ ok: false, text: e instanceof Error ? e.message : 'Could not send that.' }); }
    setBusy(false);
  }
  return (
    <>
      <Card className="vd-help">
        <h2>What do you want to see?</h2>
        <p className="text-secondary">Overview, Vouchers and My ads are always here. Switch the others on or off.</p>
        <label className="vd-check"><input type="checkbox" checked={shown.home} onChange={(e) => onShown({ ...shown, home: e.target.checked })} /> Home (what students are posting)</label>
        <label className="vd-check"><input type="checkbox" checked={shown.events} onChange={(e) => onShown({ ...shown, events: e.target.checked })} /> Events (see and post events)</label>
      </Card>
      <Card className="vd-help">
        <h2>Ask for a feature</h2>
        <p className="text-secondary">Something you wish this page could do? Tell us. We read every request.</p>
        <TextField label="What would you like?" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={100} />
        <label className="field"><span className="field__label">More detail</span><textarea rows={4} value={text} onChange={(e) => setText(e.target.value)} maxLength={1500} /></label>
        <Button disabled={busy || title.trim().length < 4 || text.trim().length < 10} onClick={() => void send()}>{busy ? 'Sending…' : 'Send request'}</Button>
        {note && <p role={note.ok ? 'status' : 'alert'} className={note.ok ? 'text-secondary' : 'form-error'}>{note.text}</p>}
      </Card>
      <Terms onAccept={() => undefined} readOnly />
    </>
  );
}

/** What a vendor sees: their own screen, not the student app. Terms first, then five tabs that open on their numbers. */
export function VendorApp() {
  const auth = useAuth();
  const [vendor, setVendor] = useState<MyVendor | null | undefined>(undefined);
  const [days, setDays] = useState(30);
  const [tab, setTab] = useState<Tab>('overview');
  const [shown, setShownState] = useState<Shown>(loadShown);
  const setShown = (v: Shown) => { setShownState(v); try { localStorage.setItem(SHOWN_KEY, JSON.stringify(v)); } catch { /* not saved */ } if (tab === 'explore' && !v.home && !v.events) setTab('overview'); };
  const canExplore = shown.home || shown.events;
  const [ads, setAds] = useState<VendorAd[] | null>(null);
  const [rewards, setRewards] = useState<VendorReward[]>([]);
  const [summary, setSummary] = useState<DeliverySummary[]>([]);
  const attention = summary.reduce((t, d) => t + d.waiting + d.problems, 0);
  const loadRewards = () => { getVendorRewards().then(setRewards, () => setRewards([])); getDeliverySummary().then(setSummary, () => setSummary([])); };
  useEffect(() => { if (vendor?.termsAccepted) loadRewards(); }, [vendor?.termsAccepted]);

  useEffect(() => { getMyVendor().then(setVendor, () => setVendor(null)); }, []);
  useEffect(() => {
    if (!vendor?.termsAccepted) return;
    let alive = true;
    setAds(null);
    getVendorAds(days).then((a) => alive && setAds(a), () => alive && setAds([]));
    return () => { alive = false; };
  }, [vendor?.termsAccepted, days]);

  return (
    <div className="vendor">
      <header className="vendor__top">
        <div className="vd-brand"><span className="vd-brand__dot">{(vendor?.business ?? 'V').charAt(0).toUpperCase()}</span><div><strong>{vendor?.business ?? 'Vendor'}</strong><small>Snacktic partner</small></div></div>
        <button type="button" className="vd-out" onClick={() => void auth.signOut()}>Sign out</button>
      </header>
      <main className="vendor__main">
        {vendor === undefined && <Loading label="Opening your vendor page" />}
        {vendor === null && <EmptyState title="Vendor page not ready">Your vendor account is not fully set up. Please contact Snacktic.</EmptyState>}
        {vendor && !vendor.termsAccepted && <Terms onAccept={() => void acceptVendorTerms().then(() => setVendor({ ...vendor, termsAccepted: true }))} />}
        {vendor?.termsAccepted && tab === 'overview' && <Overview ads={ads} rewards={rewards} summary={summary} go={setTab} days={days} onChanged={loadRewards} />}
        {vendor?.termsAccepted && tab === 'vouchers' && (
          <MyRewards rewards={rewards} summary={summary} onChanged={loadRewards} />
        )}
        {vendor?.termsAccepted && tab === 'ads' && (
          <>
            <div className="vd-seg" role="tablist" aria-label="Time range">
              {RANGES.map((r) => <button key={r.days} type="button" role="tab" aria-selected={r.days === days} onClick={() => setDays(r.days)}>{r.label}</button>)}
            </div>
            {ads === null && <Loading label="Reading your numbers" />}
            {ads && ads.length === 0 && <EmptyState title="No ads yet">Your ad will appear here once Snacktic links it to your account.</EmptyState>}
            {ads?.map((a) => <AdCard key={a.id} ad={a} days={days} />)}
            <AdRequest vendor={vendor} />
          </>
        )}
        {vendor?.termsAccepted && tab === 'explore' && <Explore shown={shown} />}
        {vendor?.termsAccepted && tab === 'help' && <Help vendor={vendor} shown={shown} onShown={setShown} />}
      </main>
      {vendor?.termsAccepted && (
        <nav className="vd-nav" aria-label="Vendor sections">
          {NAV.filter(([k]) => k !== 'explore' || canExplore).map(([k, label, icon]) => (
            <button key={k} type="button" aria-current={tab === k ? 'page' : undefined} className="vd-nav__item" onClick={() => setTab(k)}>
              <span className="vd-nav__ico">
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={icon} /></svg>
                {k === 'vouchers' && attention > 0 && <b className="vd-nav__badge" aria-label={`${attention} need attention`}>{attention}</b>}
              </span>
              <span>{label}</span>
            </button>
          ))}
        </nav>
      )}
    </div>
  );
}
