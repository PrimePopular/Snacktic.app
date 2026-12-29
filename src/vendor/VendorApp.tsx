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
      <h2>Check a voucher</h2>
      <p className="text-secondary text-small">A student shows you a code like SNK-ABC234. Look it up. When you have handed over the item, tick the box and save. The student is then asked to confirm.</p>
      <TextField label="Voucher code" value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} autoComplete="off" autoCapitalize="characters" />
      <Button disabled={busy || code.trim().length < 4} onClick={() => void look()}>Check</Button>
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
    <Card className="vendor__ad">
      <h3>{ad.title}</h3>
      <p className="text-secondary text-small">
        {ad.published ? (ad.endsAt ? `Running until ${dayFmt.format(new Date(ad.endsAt))}` : 'Running') : 'Not showing right now'}
      </p>
      <div className="vendor__facts">
        <div><strong>{n(ad.impressions)}</strong><span>views</span></div>
        <div><strong>{n(ad.reach)}</strong><span>people reached</span></div>
        <div><strong>{n(ad.clicks)}</strong><span>taps</span></div>
        <div><strong>{ad.ctr}%</strong><span>tap rate</span></div>
      </div>
      {daily && daily.length > 0 && (
        <div className="vendor__chart" role="img" aria-label="Views each day">
          {daily.map((d) => <span key={d.day} title={`${dayFmt.format(new Date(d.day))}: ${d.views} views`} style={{ height: `${Math.max(6, (d.views / peak) * 100)}%` }} />)}
        </div>
      )}
    </Card>
  );
}

type Tab = 'overview' | 'vouchers' | 'ads' | 'home' | 'events' | 'help';
const TABS: [Tab, string][] = [['overview', 'Overview'], ['vouchers', 'Vouchers'], ['ads', 'My ads'], ['home', 'Home'], ['events', 'Events'], ['help', 'Help']];
/** The optional sections a vendor can switch on or off for themselves (kept on this phone). */
type Shown = { home: boolean; events: boolean };
const SHOWN_KEY = 'snacktic.vendor.shown';
function loadShown(): Shown {
  try { const v = JSON.parse(localStorage.getItem(SHOWN_KEY) ?? '{}') as Partial<Shown>; return { home: v.home !== false, events: v.events !== false }; } catch { return { home: true, events: true }; }
}
const ago = (iso: string): string => { const m = Math.max(1, Math.round((Date.now() - new Date(iso).getTime()) / 60000)); return m < 60 ? `${m}m` : m < 1440 ? `${Math.round(m / 60)}h` : `${Math.round(m / 1440)}d`; };

function Stat({ value, label, tone = '' }: { value: string; label: string; tone?: string }) {
  return <div className={`vd-stat ${tone}`}><strong>{value}</strong><span>{label}</span></div>;
}

function Overview({ vendor, ads, rewards, summary, go }: { vendor: MyVendor; ads: VendorAd[] | null; rewards: VendorReward[]; summary: DeliverySummary[]; go: (t: Tab) => void }) {
  const sum = (f: (a: VendorAd) => number) => (ads ?? []).reduce((t, a) => t + f(a), 0);
  const bought = rewards.reduce((t, r) => t + r.bought, 0);
  const waiting = summary.reduce((t, d) => t + d.waiting, 0);
  const problems = summary.reduce((t, d) => t + d.problems, 0);
  const confirmed = summary.reduce((t, d) => t + d.confirmed, 0);
  const best = [...(ads ?? [])].sort((a, b) => b.impressions - a.impressions)[0];
  return (
    <>
      <section className="vd-hero">
        <p className="vd-hero__hi">Hello, {vendor.business}</p>
        <h1>Here is how you are doing on Snacktic</h1>
      </section>
      {(waiting > 0 || problems > 0) && (
        <section className="vd-todo" aria-label="Needs your attention">
          {waiting > 0 && <button type="button" onClick={() => go('vouchers')}><strong>{waiting}</strong><span>{waiting === 1 ? 'student is waiting for their item' : 'students are waiting for their items'}</span></button>}
          {problems > 0 && <button type="button" className="vd-todo--bad" onClick={() => go('vouchers')}><strong>{problems}</strong><span>{problems === 1 ? 'student says they did not get their item' : 'students say they did not get their items'}</span></button>}
        </section>
      )}
      <section className="vd-stats" aria-label="Your numbers">
        <Stat value={ads ? n(sum((a) => a.impressions)) : '…'} label="ad views" />
        <Stat value={ads ? n(sum((a) => a.reach)) : '…'} label="people reached" />
        <Stat value={ads ? n(sum((a) => a.clicks)) : '…'} label="taps on your ads" />
        <Stat value={n(bought)} label="vouchers sold" />
        <Stat value={n(confirmed)} label="deliveries confirmed" />
      </section>
      {best && (
        <Card className="vd-best">
          <h2>Your best ad</h2>
          <p><strong>{best.title}</strong> has {n(best.impressions)} views and {n(best.clicks)} taps.</p>
          <Button variant="secondary" onClick={() => go('ads')}>See all my ads</Button>
        </Card>
      )}
      <Card className="vd-tip">
        <h2>Get more sales</h2>
        <p className="text-secondary">Students buy a voucher with points, then come to you for the discount. The sooner you hand the item over and tick the delivery box, the sooner the student confirms, and the more students trust your offer.</p>
      </Card>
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
    <Card className="vd-help">
      <h2>Want your ad somewhere else?</h2>
      <p className="text-secondary">Tell us where you would like your ad to show, and what it is for.</p>
      <SelectField label="Where" value={where} onChange={(e) => setWhere(e.target.value)}>{PLACES.map((p) => <option key={p}>{p}</option>)}</SelectField>
      <label className="field"><span className="field__label">What should the ad say?</span><textarea rows={3} value={text} onChange={(e) => setText(e.target.value)} maxLength={1000} /></label>
      <Button disabled={busy || text.trim().length < 10} onClick={() => void send()}>{busy ? 'Sending…' : 'Send request'}</Button>
      {note && <p role={note.ok ? 'status' : 'alert'} className={note.ok ? 'text-secondary' : 'form-error'}>{note.text}</p>}
    </Card>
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
  const setShown = (v: Shown) => { setShownState(v); try { localStorage.setItem(SHOWN_KEY, JSON.stringify(v)); } catch { /* not saved */ } if ((tab === 'home' && !v.home) || (tab === 'events' && !v.events)) setTab('overview'); };
  const tabs = TABS.filter(([k]) => (k !== 'home' || shown.home) && (k !== 'events' || shown.events));
  const [ads, setAds] = useState<VendorAd[] | null>(null);
  const [rewards, setRewards] = useState<VendorReward[]>([]);
  const [summary, setSummary] = useState<DeliverySummary[]>([]);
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
        <Button variant="secondary" onClick={() => void auth.signOut()}>Sign out</Button>
      </header>
      {vendor?.termsAccepted && (
        <nav className="vd-tabs" role="tablist" aria-label="Vendor sections">
          {tabs.map(([k, label]) => <button key={k} type="button" role="tab" aria-selected={tab === k} className="vd-tab" onClick={() => setTab(k)}>{label}</button>)}
        </nav>
      )}
      <main className="vendor__main">
        {vendor === undefined && <Loading label="Opening your vendor page" />}
        {vendor === null && <EmptyState title="Vendor page not ready">Your vendor account is not fully set up. Please contact Snacktic.</EmptyState>}
        {vendor && !vendor.termsAccepted && <Terms onAccept={() => void acceptVendorTerms().then(() => setVendor({ ...vendor, termsAccepted: true }))} />}
        {vendor?.termsAccepted && tab === 'overview' && <Overview vendor={vendor} ads={ads} rewards={rewards} summary={summary} go={setTab} />}
        {vendor?.termsAccepted && tab === 'vouchers' && (
          <>
            <VoucherDesk onChanged={loadRewards} />
            <MyRewards rewards={rewards} summary={summary} onChanged={loadRewards} />
          </>
        )}
        {vendor?.termsAccepted && tab === 'ads' && (
          <>
            <div className="vendor__ranges" role="group" aria-label="Time range">
              {RANGES.map((r) => <Button key={r.days} variant={r.days === days ? 'primary' : 'secondary'} onClick={() => setDays(r.days)}>{r.label}</Button>)}
            </div>
            {ads === null && <Loading label="Reading your numbers" />}
            {ads && ads.length === 0 && <EmptyState title="No ads yet">Your ad will appear here once Snacktic links it to your account.</EmptyState>}
            {ads?.map((a) => <AdCard key={a.id} ad={a} days={days} />)}
            <AdRequest vendor={vendor} />
          </>
        )}
        {vendor?.termsAccepted && tab === 'home' && <VendorHome />}
        {vendor?.termsAccepted && tab === 'events' && <VendorEvents />}
        {vendor?.termsAccepted && tab === 'help' && <Help vendor={vendor} shown={shown} onShown={setShown} />}
      </main>
    </div>
  );
}
