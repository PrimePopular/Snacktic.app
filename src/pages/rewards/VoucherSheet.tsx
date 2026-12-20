import { useEffect, useId, useState } from 'react';
import { listMyVouchers, voucherMessage, whatsappLink } from '../../features/vendors';
import type { Voucher } from '../../features/vendors';
import { Button, Modal } from '../../shared/components';
import './vouchers.css';

const dayFmt = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short' });

/** The code a student shows the vendor, with a button that opens WhatsApp to the vendor with the message already written. */
export function VoucherSheet({ voucher, onClose, fresh = false }: { voucher: Voucher | null; onClose: () => void; fresh?: boolean }) {
  const titleId = useId();
  const link = voucher ? whatsappLink(voucher.whatsapp, voucherMessage(voucher)) : null;
  return (
    <Modal open={voucher !== null} onClose={onClose} labelledBy={titleId}>
      {voucher && (
        <div className="voucher-sheet">
          <h2 id={titleId}>{fresh ? "It's yours!" : 'Your voucher'}</h2>
          <p><strong>{voucher.title}</strong>{voucher.business ? ` · ${voucher.business}` : ''}</p>
          <p className="voucher-sheet__code">{voucher.code}</p>
          <p className="text-secondary text-small">
            {voucher.status === 'used' ? 'This voucher has been used.' : voucher.status === 'expired' ? 'This voucher has expired.' : `Show this code to the vendor. It works once, until ${dayFmt.format(new Date(voucher.expiresAt))}.`}
          </p>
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
  useEffect(() => { listMyVouchers().then(setList, () => setList([])); }, [refreshKey]);
  if (list.length === 0) return null;
  return (
    <section className="my-vouchers" aria-label="My vouchers">
      <h2>My vouchers</h2>
      <ul>
        {list.map((v) => (
          <li key={v.code}>
            <button type="button" onClick={() => setOpen(v)}>
              <strong>{v.title}</strong>
              <span className="text-secondary text-small">{v.business} · {v.code}</span>
              <span className={`my-vouchers__status my-vouchers__status--${v.status}`}>{v.status === 'unused' ? 'Ready to use' : v.status === 'used' ? 'Used' : 'Expired'}</span>
            </button>
          </li>
        ))}
      </ul>
      <VoucherSheet voucher={open} onClose={() => setOpen(null)} />
    </section>
  );
}
