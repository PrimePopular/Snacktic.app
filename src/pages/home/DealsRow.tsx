import { useEffect, useState } from 'react';
import { claimVoucher, listDeals, voucherMessage, whatsappLink } from '../../features/vendors';
import type { Deal, Voucher } from '../../features/vendors';
import { Button, Modal } from '../../shared/components';
import './deals.css';

const dayFmt = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short' });

/** Student deals from vendors. Tap one to get your own voucher code. Shows nothing when there are no deals. */
export function DealsRow() {
  const [deals, setDeals] = useState<Deal[]>([]);
  const [open, setOpen] = useState<Deal | null>(null);
  const [voucher, setVoucher] = useState<Voucher | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = () => { listDeals().then(setDeals, () => setDeals([])); };
  useEffect(load, []);

  if (deals.length === 0) return null;

  async function take(deal: Deal) {
    setBusy(true);
    setError(null);
    try {
      setVoucher(await claimVoucher(deal.offerId));
      load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not get the voucher.');
    } finally {
      setBusy(false);
    }
  }
  const close = () => { setOpen(null); setVoucher(null); setError(null); };
  const link = voucher ? whatsappLink(voucher.whatsapp, voucherMessage(voucher)) : null;

  return (
    <section className="deals" aria-labelledby="deals-heading">
      <h2 id="deals-heading" className="deals__title">Student deals</h2>
      <ul className="deals__row">
        {deals.map((d) => (
          <li key={d.offerId}>
            <button type="button" className="deals__card" onClick={() => setOpen(d)}>
              <span className="deals__discount">{d.discount || 'Deal'}</span>
              <strong>{d.title}</strong>
              <span className="deals__biz">{d.business}</span>
              {d.myStatus === 'unused' && <span className="deals__chip">You have a voucher</span>}
              {d.myStatus === 'used' && <span className="deals__chip">Used</span>}
            </button>
          </li>
        ))}
      </ul>
      <Modal open={open !== null} onClose={close} labelledBy="deal-title" className="deals__modal">
        {open && (
          <div className="deals__sheet">
            <h2 id="deal-title">{open.title}</h2>
            <p className="deals__biz">{open.business}{open.endsAt ? ` · until ${dayFmt.format(new Date(open.endsAt))}` : ''}</p>
            {open.discount && <p className="deals__big">{open.discount}</p>}
            {open.details && <p>{open.details}</p>}
            {open.spotsLeft !== null && <p className="text-secondary text-small">{open.spotsLeft} vouchers left</p>}
            {error && <p role="alert" className="deals__error">{error}</p>}
            {(voucher || open.myCode) ? (
              <>
                <p className="text-secondary text-small">Your code. Show it to the vendor, or send it on WhatsApp. It works once.</p>
                <p className="deals__code">{voucher?.code ?? open.myCode}</p>
                {open.myStatus === 'used' && <p className="text-secondary">This voucher has been used.</p>}
                {open.myStatus === 'expired' && <p className="text-secondary">This voucher has expired.</p>}
                {(() => { const l = link ?? null; return l && open.myStatus !== 'used' ? <Button onClick={() => window.open(l, '_blank', 'noopener')}>Message the vendor on WhatsApp</Button> : null; })()}
              </>
            ) : (
              <Button disabled={busy} onClick={() => void take(open)}>Get my voucher</Button>
            )}
            <Button variant="secondary" onClick={close}>Close</Button>
          </div>
        )}
      </Modal>
    </section>
  );
}
