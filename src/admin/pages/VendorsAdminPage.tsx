import { useCallback, useEffect, useState } from 'react';
import { listAllAds } from '../../features/ads';
import type { Ad } from '../../features/ads';
import { ownerMakeVendor, ownerOffers, ownerRemoveVendor, ownerSaveOffer, ownerSetAdVendor, ownerSetOfferActive, ownerVendors } from '../../features/vendors';
import type { OwnerOffer, OwnerVendor } from '../../features/vendors';
import { Button, Card, Loading, SelectField, TextField } from '../../shared/components';

/** Owner only: turn an account into a vendor, and link ads to them. The vendor then sees only their own ad numbers. */
export function VendorsAdminPage() {
  const [vendors, setVendors] = useState<OwnerVendor[] | null>(null);
  const [ads, setAds] = useState<Ad[]>([]);
  const [offers, setOffers] = useState<OwnerOffer[]>([]);
  const [draft, setDraft] = useState<{ vendor: string; title: string; details: string; discount: string; days: string; max: string } | null>(null);
  const [email, setEmail] = useState('');
  const [business, setBusiness] = useState('');
  const [whatsapp, setWhatsapp] = useState('');
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const [v, a, o] = await Promise.all([ownerVendors(), listAllAds(), ownerOffers().catch(() => [] as OwnerOffer[])]);
      setVendors(v);
      setAds(a);
      setOffers(o);
    } catch (e) {
      setVendors([]);
      setMessage(`${e instanceof Error ? e.message : 'Could not load vendors.'} Has supabase/073_vendors.sql been run?`);
    }
  }, []);
  useEffect(() => { void load(); }, [load]);

  async function run(fn: () => Promise<unknown>, done: string) {
    setBusy(true);
    setMessage(null);
    try { await fn(); setMessage(done); await load(); } catch (e) { setMessage(e instanceof Error ? e.message : 'Something went wrong.'); } finally { setBusy(false); }
  }

  if (vendors === null) return <Loading label="Loading vendors" />;
  const linked = new Set(vendors.flatMap((v) => v.ads.map((a) => a.id)));
  const free = ads.filter((a) => !linked.has(a.id));

  return (
    <section aria-labelledby="vendors-heading" className="badges-admin">
      <div>
        <h1 id="vendors-heading">Vendors</h1>
        <p className="text-secondary">Make an existing account a vendor. They get their own screen and see only their own ads. Team accounts cannot be vendors: use a separate account.</p>
      </div>
      <Card>
        <h2>Add a vendor</h2>
        <TextField label="Their account email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="off" />
        <TextField label="Business name" value={business} onChange={(e) => setBusiness(e.target.value)} />
        <TextField label="Business WhatsApp (optional)" value={whatsapp} onChange={(e) => setWhatsapp(e.target.value)} />
        <Button disabled={busy || !email.trim() || !business.trim()} onClick={() => void run(async () => { await ownerMakeVendor(email, business, whatsapp); setEmail(''); setBusiness(''); setWhatsapp(''); }, 'Vendor added. They see the vendor screen the next time they open the app.')}>Make vendor</Button>
      </Card>
      {message && <p role="status" className="text-secondary">{message}</p>}
      {vendors.map((v) => (
        <Card key={v.userId}>
          <h2>{v.business}</h2>
          <p className="text-secondary text-small">{v.username} · {v.email}{v.whatsapp ? ` · ${v.whatsapp}` : ''} · {v.termsAccepted ? 'terms accepted' : 'has not accepted the terms yet'}</p>
          {v.ads.length === 0 ? <p className="text-secondary text-small">No ads linked yet.</p> : (
            <ul className="badges-admin__list">
              {v.ads.map((a) => (
                <li key={a.id}>
                  <span>{a.title}</span>
                  <Button variant="secondary" disabled={busy} onClick={() => void run(() => ownerSetAdVendor(a.id, null), 'Ad unlinked.')}>Unlink</Button>
                </li>
              ))}
            </ul>
          )}
          {free.length > 0 && (
            <SelectField label="Link an ad" value="" onChange={(e) => { const id = e.target.value; if (id) void run(() => ownerSetAdVendor(id, v.userId), 'Ad linked.'); }}>
              <option value="">Choose an ad…</option>
              {free.map((a) => <option key={a.id} value={a.id}>{a.title}</option>)}
            </SelectField>
          )}
          <h3>Offers for students</h3>
          {offers.filter((o) => o.vendorId === v.userId).map((o) => (
            <p key={o.offerId} className="text-small">
              <strong>{o.title}</strong>{o.discount ? ` · ${o.discount}` : ''} · {o.claimed} taken, {o.used} used{o.active ? '' : ' · paused'}{' '}
              <Button variant="secondary" disabled={busy} onClick={() => void run(() => ownerSetOfferActive(o.offerId, !o.active), o.active ? 'Offer paused.' : 'Offer live again.')}>{o.active ? 'Pause' : 'Resume'}</Button>
            </p>
          ))}
          {draft?.vendor === v.userId ? (
            <div>
              <TextField label="Offer title (for example: Any large pizza)" value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} />
              <TextField label="Discount shown on the card (for example: 20% off)" value={draft.discount} onChange={(e) => setDraft({ ...draft, discount: e.target.value })} />
              <TextField label="Details (optional)" value={draft.details} onChange={(e) => setDraft({ ...draft, details: e.target.value })} />
              <TextField label="Runs for how many days (blank = no end)" inputMode="numeric" value={draft.days} onChange={(e) => setDraft({ ...draft, days: e.target.value.replace(/\D/g, '') })} />
              <TextField label="Most vouchers to give out (blank = no limit)" inputMode="numeric" value={draft.max} onChange={(e) => setDraft({ ...draft, max: e.target.value.replace(/\D/g, '') })} />
              <Button disabled={busy || !draft.title.trim()} onClick={() => void run(async () => {
                const ends = draft.days ? new Date(Date.now() + Number(draft.days) * 86400000).toISOString() : null;
                await ownerSaveOffer(v.userId, draft.title.trim(), draft.details.trim(), draft.discount.trim(), ends, draft.max ? Number(draft.max) : null);
                setDraft(null);
              }, 'Offer added. Students see it on Home under "Student deals".')}>Add offer</Button>
              <Button variant="secondary" onClick={() => setDraft(null)}>Cancel</Button>
            </div>
          ) : (
            <Button variant="secondary" onClick={() => setDraft({ vendor: v.userId, title: '', details: '', discount: '', days: '30', max: '' })}>Add an offer</Button>
          )}
          <Button variant="secondary" disabled={busy} onClick={() => { if (window.confirm(`Remove ${v.business} as a vendor? Their account becomes a normal student account.`)) void run(() => ownerRemoveVendor(v.userId), 'Vendor removed.'); }}>Remove vendor</Button>
        </Card>
      ))}
    </section>
  );
}
