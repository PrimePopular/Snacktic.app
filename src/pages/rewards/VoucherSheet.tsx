import { useEffect, useId, useState } from 'react';
import { confirmDelivery, listMyVouchers, voucherMessage, whatsappLink } from '../../features/vendors';
import type { Voucher } from '../../features/vendors';
import { Button, Modal } from '../../shared/components';
import './vouchers.css';

const dayFmt = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short' });

/** The code a student shows the vendor, with a button that opens WhatsApp to the vendor with the message already written. */
export function VoucherSheet({ voucher, onClose, onChanged, fresh = false }: { voucher: Voucher | null; onClose: () => void; onChanged?: () => void; fresh?: boolean }) {
  const titleId = useId();
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');
  async function answer(got: boolean) {
    if (!voucher) return;
    setBusy(true); setNote('');
    try { await confirmDelivery(voucher.code, got); onChanged?.(); onClose(); } catch (e) { setNote(e instanceof Error ? e.message : 'Could not send that.'); }
    setBusy(false);
  }
  const link = voucher ? whatsappLink(voucher.whatsapp, voucherMessage(voucher)) : null;
  return (
    <Modal open={voucher !== null} onClose={onClose} labelledBy={titleId}>
      {voucher && (
        <div className="voucher-sheet">
          <h2 id={titleId}>{fresh ? "It's yours!" : 'Your voucher'}</h2>
          <p><strong>{voucher.title}</strong>{voucher.business ? ` · ${voucher.business}` : ''}</p>
          <p className="voucher-sheet__code">{voucher.code}</p>
          <p className="text-secondary text-small">
            {voucher.status === 'confirmed' ? 'You confirmed you got your item. All done.' : voucher.status === 'problem' ? 'You told us you did not get it. The Snacktic team will follow this up.' : voucher.status === 'delivered' ? 'The vendor says your item was delivered.' : voucher.status === 'used' ? 'The vendor has used this voucher and is handing over your item.' : voucher.status === 'expired' ? 'This voucher has expired.' : `Show this code to the vendor. It works once, until ${dayFmt.format(new Date(voucher.expiresAt))}.`}
          </p>
          {voucher.status === 'delivered' && (
            <>
              <p><strong>Did you get your item?</strong></p>
              <Button disabled={busy} onClick={() => void answer(true)}>Yes, I got it</Button>
              <Button variant="secondary" disabled={busy} onClick={() => void answer(false)}>No, I did not get it</Button>
              {note && <p role="alert" className="form-error">{note}</p>}
            </>
          )}
          {link && voucher.status === 'unused' && <Button onClick={() => window.open(link, '_blank', 'noopener')}>Message the vendor on WhatsApp</Button>}
          <Button variant="secondary" onClick={onClose}>Close</Button>
        </div>
      )}
    </Modal>
  );
}

/** "My vouchers" on the Rewards page. Shows nothing until the person has bought one. */
export function MyVouchers({ refreshKey }: { refreshKey: number }) {
  const [list, setList] = useState<Voucher[]>([]);
  const [open, setOpen] = useState<Voucher | null>(null);
  const [tick, setTick] = useState(0);
  useEffect(() => { listMyVouchers().then(setList, () => setList([])); }, [refreshKey, tick]);
  const toConfirm = list.filter((v) => v.status === 'delivered').length;
  if (list.length === 0) return null;
  return (
    <section className="my-vouchers" aria-label="My vouchers">
      <h2>My vouchers</h2>
      {toConfirm > 0 && <p className="my-vouchers__ask" role="status">{toConfirm === 1 ? 'A vendor says your item was delivered. Tap it and tell us if you got it.' : `${toConfirm} vendors say your items were delivered. Tap each one and tell us if you got it.`}</p>}
      <ul>
        {list.map((v) => (
          <li key={v.code}>
            <button type="button" onClick={() => setOpen(v)}>
              <strong>{v.title}</strong>
              <span className="text-secondary text-small">{v.business} · {v.code}</span>
              <span className={`my-vouchers__status my-vouchers__status--${v.status}`}>{({ unused: 'Ready to use', used: 'Used, waiting for delivery', expired: 'Expired', delivered: 'Did you get it?', confirmed: 'Delivered', problem: 'Reported, we are checking' } as Record<string, string>)[v.status]}</span>
            </button>
          </li>
        ))}
      </ul>
      <VoucherSheet voucher={open} onClose={() => setOpen(null)} onChanged={() => setTick((n) => n + 1)} />
    </section>
  );
}
