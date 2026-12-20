import { useEffect, useState } from 'react';
import { useAuth } from '../features/authentication';
import { acceptVendorTerms, getMyVendor, getVendorAdDaily, getVendorAds } from '../features/vendors';
import type { MyVendor, VendorAd, VendorDay } from '../features/vendors';
import { Button, Card, EmptyState, Loading } from '../shared/components';
import './vendor.css';

const RANGES = [{ days: 7, label: '7 days' }, { days: 30, label: '30 days' }, { days: 90, label: '90 days' }];
const n = (v: number) => v.toLocaleString();
const dayFmt = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short' });

function Terms({ onAccept }: { onAccept: () => void }) {
  const [busy, setBusy] = useState(false);
  return (
    <Card className="vendor__terms">
      <h2>Partnership terms</h2>
      <ul>
        <li>You give Snacktic students the discount we agreed. Students pay you directly. Snacktic never handles the money.</li>
        <li>You honour every voucher that is real and not used yet, and you tell us when your stock runs out.</li>
        <li>In return, Snacktic runs your ad for the agreed time.</li>
        <li>If you refuse an agreed discount or do not deliver, you can be removed from the program.</li>
      </ul>
      <Button disabled={busy} onClick={() => { setBusy(true); onAccept(); }}>I agree</Button>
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

/** What a vendor sees: their own screen, not the student app. Terms first, then the numbers for their ads. */
export function VendorApp() {
  const auth = useAuth();
  const [vendor, setVendor] = useState<MyVendor | null | undefined>(undefined);
  const [days, setDays] = useState(30);
  const [ads, setAds] = useState<VendorAd[] | null>(null);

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
        <div>
          <strong>Snacktic</strong>
          <span className="text-secondary"> · {vendor?.business ?? 'Vendor'}</span>
        </div>
        <Button variant="secondary" onClick={() => void auth.signOut()}>Sign out</Button>
      </header>
      <main className="vendor__main">
        {vendor === undefined && <Loading label="Opening your vendor page" />}
        {vendor === null && <EmptyState title="Vendor page not ready">Your vendor account is not fully set up. Please contact Snacktic.</EmptyState>}
        {vendor && !vendor.termsAccepted && <Terms onAccept={() => void acceptVendorTerms().then(() => setVendor({ ...vendor, termsAccepted: true }))} />}
        {vendor?.termsAccepted && (
          <>
            <h1>My ads</h1>
            <p className="text-secondary">How your ads are doing on Snacktic, updated live.</p>
            <div className="vendor__ranges" role="group" aria-label="Time range">
              {RANGES.map((r) => <Button key={r.days} variant={r.days === days ? 'primary' : 'secondary'} onClick={() => setDays(r.days)}>{r.label}</Button>)}
            </div>
            {ads === null && <Loading label="Reading your numbers" />}
            {ads && ads.length === 0 && <EmptyState title="No ads yet">Your ad will appear here once Snacktic links it to your account.</EmptyState>}
            {ads?.map((a) => <AdCard key={a.id} ad={a} days={days} />)}
          </>
        )}
      </main>
    </div>
  );
}
