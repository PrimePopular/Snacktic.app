import { useCallback, useEffect, useState } from 'react';
import type { ChangeEvent, FormEvent } from 'react';
import {
  listFpOrders,
  ownerDeleteProduct,
  ownerDeleteSlot,
  ownerGetSettings,
  ownerListProducts,
  ownerListSlots,
  ownerRelease,
  ownerSaveProduct,
  ownerSaveSlot,
  ownerSetSettings,
  setFpOrderStatus,
} from '../../features/fp-store';
import type { FpOrder, OwnerProduct, OwnerSlot, StoreSettings } from '../../features/fp-store';
import { pictureUrl, removePicture, uploadPicture } from '../../services/pictures';
import { Button, CheckboxField, Loading, SelectField, TextField } from '../../shared/components';

type Tab = 'products' | 'look' | 'orders';
type SlotKind = OwnerSlot['slot'];

const SLOT_NAMES: Record<SlotKind, string> = {
  entrance: 'Entrance (the opening picture)',
  top: 'Top banner',
  wide: 'Wide banner between rows (up to 6)',
  box: 'Boxed slot among the products (up to 6)',
  footer: 'Footer strip',
};

const stamp = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

/** A picture chooser: uploads as soon as a picture is picked and hands back the stored path. */
function PictureField({ label, path, onChange, onError }: { label: string; path: string | null; onChange: (p: string | null) => void; onError: (m: string) => void }) {
  const [busy, setBusy] = useState(false);
  async function pick(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setBusy(true);
    try {
      onChange(await uploadPicture(file));
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Could not upload that picture.');
    }
    setBusy(false);
  }
  return (
    <div className="form-group">
      <label>
        {label}
        <input type="file" accept="image/jpeg,image/png,image/webp" onChange={(e) => void pick(e)} disabled={busy} />
      </label>
      {busy && <p className="text-secondary text-small">Uploading…</p>}
      {path && (
        <p>
          <img src={pictureUrl(path)} alt="" style={{ maxWidth: 160, maxHeight: 120, borderRadius: 8 }} />{' '}
          <button type="button" className="link-button" onClick={() => onChange(null)}>Remove</button>
        </p>
      )}
    </div>
  );
}

/**
 * Friend Points store, in Admin. Products (hidden until released), look and sponsor slots, and orders. Only the owner can change
 * the store; admins can see orders and mark them delivered. Prices are always the owner's.
 */
export function FpStoreAdminPage({ owner }: { owner: boolean }) {
  const [tab, setTab] = useState<Tab>(owner ? 'products' : 'orders');
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [loaded, setLoaded] = useState(false);

  const [products, setProducts] = useState<OwnerProduct[]>([]);
  const [settings, setSettings] = useState<StoreSettings | null>(null);
  const [slots, setSlots] = useState<OwnerSlot[]>([]);
  const [orders, setOrders] = useState<FpOrder[]>([]);

  const [editing, setEditing] = useState<{ id: string | null; name: string; description: string; image: string | null; price: string; stock: string; active: boolean } | null>(null);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [slotDraft, setSlotDraft] = useState<{ slot: SlotKind; image: string | null; link: string; caption: string } | null>(null);

  const loadAll = useCallback(async () => {
    const jobs: Promise<unknown>[] = [listFpOrders().then(setOrders)];
    if (owner) jobs.push(ownerListProducts().then(setProducts), ownerGetSettings().then(setSettings), ownerListSlots().then(setSlots));
    await Promise.all(jobs);
  }, [owner]);

  useEffect(() => {
    void loadAll()
      .catch((err: unknown) => {
        console.error('[admin] fp store', err);
        setError('Could not load this page. Make sure supabase/042_fp_store.sql has been run.');
      })
      .finally(() => setLoaded(true));
  }, [loadAll]);

  async function run(action: () => Promise<string>) {
    setError(null);
    setMessage(null);
    setBusy(true);
    try {
      setMessage(await action());
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong.');
    }
    setBusy(false);
  }

  function saveProduct(event: FormEvent) {
    event.preventDefault();
    if (!editing) return;
    const price = Number(editing.price);
    const stock = editing.stock.trim() === '' ? null : Number(editing.stock);
    if (!Number.isInteger(price) || price < 1) return setError('The price must be a whole number of Friend Points, 1 or more.');
    if (stock !== null && (!Number.isInteger(stock) || stock < 0)) return setError('Stock must be a whole number, or empty for unlimited.');
    void run(async () => {
      await ownerSaveProduct({ id: editing.id, name: editing.name, description: editing.description, image: editing.image, price, stock, active: editing.active });
      setEditing(null);
      return editing.id ? 'Saved.' : 'Product added. It is hidden until you release it.';
    });
  }

  if (!loaded) return <Loading label="Loading" />;

  const hidden = products.filter((p) => p.publishedAt === null && p.active);
  const released = products.filter((p) => p.publishedAt !== null || !p.active);
  const pickedHidden = hidden.filter((p) => picked.has(p.id)).map((p) => p.id);

  return (
    <section aria-labelledby="fps-admin" className="ann">
      <h1 id="fps-admin">Friend Points store</h1>
      <p className="text-secondary">A separate store for the length of a Find Your Friend challenge, paid for with Friend Points. Products stay hidden until you release them.</p>
      {error && <p className="form-error" role="alert">{error}</p>}
      {message && <p className="form-notice" role="status">{message}</p>}

      <div className="market-tabs" role="tablist">
        {owner && <button type="button" role="tab" aria-selected={tab === 'products'} className={`market-tab ${tab === 'products' ? 'market-tab--on' : ''}`} onClick={() => setTab('products')}>Products</button>}
        {owner && <button type="button" role="tab" aria-selected={tab === 'look'} className={`market-tab ${tab === 'look' ? 'market-tab--on' : ''}`} onClick={() => setTab('look')}>Look and sponsor</button>}
        <button type="button" role="tab" aria-selected={tab === 'orders'} className={`market-tab ${tab === 'orders' ? 'market-tab--on' : ''}`} onClick={() => setTab('orders')}>Orders ({orders.filter((o) => o.status === 'pending').length})</button>
      </div>

      {tab === 'products' && owner && (
        <>
          <div className="ann__actions">
            <Button onClick={() => { setError(null); setEditing({ id: null, name: '', description: '', image: null, price: '', stock: '', active: true }); }}>Add a product</Button>
          </div>

          {editing && (
            <form className="ann__form" onSubmit={saveProduct} noValidate>
              <TextField label="Name" value={editing.name} maxLength={80} onChange={(e) => setEditing({ ...editing, name: e.target.value })} />
              <TextField label="Description" value={editing.description} maxLength={1000} onChange={(e) => setEditing({ ...editing, description: e.target.value })} />
              <PictureField label="Picture" path={editing.image} onChange={(p) => setEditing({ ...editing, image: p })} onError={setError} />
              <TextField label="Price in Friend Points" type="number" inputMode="numeric" min={1} value={editing.price} onChange={(e) => setEditing({ ...editing, price: e.target.value })} />
              <TextField label="How many in stock (empty = unlimited)" type="number" inputMode="numeric" min={0} value={editing.stock} onChange={(e) => setEditing({ ...editing, stock: e.target.value })} />
              <CheckboxField checked={editing.active} onChange={(e) => setEditing({ ...editing, active: e.target.checked })}>Available (untick to hide it again)</CheckboxField>
              <div className="ann__actions">
                <Button type="submit" disabled={busy}>Save</Button>
                <Button variant="secondary" disabled={busy} onClick={() => setEditing(null)}>Cancel</Button>
              </div>
            </form>
          )}

          <h2>Waiting to be released ({hidden.length})</h2>
          {hidden.length === 0 ? <p className="text-secondary">Nothing waiting. New products start here, hidden from students.</p> : (
            <>
              <ul className="sec-list">
                {hidden.map((p) => (
                  <li key={p.id} className="sec-item">
                    <CheckboxField checked={picked.has(p.id)} onChange={(e) => { const next = new Set(picked); if (e.target.checked) next.add(p.id); else next.delete(p.id); setPicked(next); }}>
                      <strong>{p.name}</strong> · {p.price} FP · {p.stock === null ? 'unlimited' : `${p.stock} in stock`}
                    </CheckboxField>
                    <Button variant="secondary" disabled={busy} onClick={() => setEditing({ id: p.id, name: p.name, description: p.description, image: p.image, price: String(p.price), stock: p.stock === null ? '' : String(p.stock), active: p.active })}>Edit</Button>
                  </li>
                ))}
              </ul>
              <div className="ann__actions">
                <Button disabled={busy || pickedHidden.length === 0} onClick={() => { if (window.confirm(`Release ${pickedHidden.length} selected product(s) and tell everyone?`)) void run(async () => { const n = await ownerRelease(pickedHidden); setPicked(new Set()); return `Released ${n}. One notification was sent.`; }); }}>
                  Release selected ({pickedHidden.length})
                </Button>
                <Button variant="secondary" disabled={busy} onClick={() => { if (window.confirm(`Release all ${hidden.length} waiting products and tell everyone?`)) void run(async () => { const n = await ownerRelease(null); setPicked(new Set()); return `Released ${n}. One notification was sent.`; }); }}>
                  Release all ({hidden.length})
                </Button>
              </div>
            </>
          )}

          <h2>Released and other products ({released.length})</h2>
          <ul className="sec-list">
            {released.map((p) => (
              <li key={p.id} className="sec-item">
                <span>
                  <strong>{p.name}</strong> · {p.price} FP · {p.stock === null ? 'unlimited' : `${p.stock} left`} · {p.orders} ordered{!p.active ? ' · hidden' : ''}
                  {p.publishedAt && <span className="text-secondary text-small"> · released {stamp.format(new Date(p.publishedAt))}</span>}
                </span>
                <span>
                  <Button variant="secondary" disabled={busy} onClick={() => setEditing({ id: p.id, name: p.name, description: p.description, image: p.image, price: String(p.price), stock: p.stock === null ? '' : String(p.stock), active: p.active })}>Edit</Button>{' '}
                  <Button variant="ghost" disabled={busy} onClick={() => { if (window.confirm(`Delete "${p.name}"? Existing orders keep its name.`)) void run(async () => { await ownerDeleteProduct(p.id); if (p.image) void removePicture(p.image); return 'Deleted.'; }); }}>Delete</Button>
                </span>
              </li>
            ))}
          </ul>
        </>
      )}

      {tab === 'look' && owner && settings && (
        <>
          <form className="ann__form" onSubmit={(e) => { e.preventDefault(); void run(async () => { await ownerSetSettings(settings); return 'Saved.'; }); }}>
            <CheckboxField checked={settings.open} onChange={(e) => setSettings({ ...settings, open: e.target.checked })}>The store is open (while a challenge is live)</CheckboxField>
            <SelectField label="Sponsor" value={settings.sponsorMode} onChange={(e) => setSettings({ ...settings, sponsorMode: e.target.value === 'outside' ? 'outside' : 'snacktic' })}>
              <option value="snacktic">Snacktic (our own branding fills empty slots)</option>
              <option value="outside">An outside sponsor (only its slots, nothing from Snacktic)</option>
            </SelectField>
            <TextField label="Sponsor name (shown as Sponsored by)" value={settings.sponsorName} maxLength={60} onChange={(e) => setSettings({ ...settings, sponsorName: e.target.value })} />
            <TextField label="Main colour" value={settings.primary} hint="Like #d6402b" onChange={(e) => setSettings({ ...settings, primary: e.target.value })} />
            <TextField label="Second colour" value={settings.accent} hint="Like #ffb703" onChange={(e) => setSettings({ ...settings, accent: e.target.value })} />
            <TextField label="Show the NEW tag for (hours)" type="number" inputMode="numeric" min={1} max={168} value={String(settings.newHours)} onChange={(e) => setSettings({ ...settings, newHours: Number(e.target.value) || 0 })} />
            <TextField label="Most of one product one student can buy" type="number" inputMode="numeric" min={1} value={String(settings.limitPerProduct)} onChange={(e) => setSettings({ ...settings, limitPerProduct: Number(e.target.value) || 0 })} hint="1 stops one person emptying a shelf." />
            <div className="ann__actions"><Button type="submit" disabled={busy}>Save</Button></div>
          </form>

          <h2>Sponsor slots</h2>
          <p className="text-secondary">Pictures only for now. A link is optional and must start with https://.</p>
          <ul className="sec-list">
            {slots.map((s) => (
              <li key={s.id} className="sec-item">
                <span>
                  <img src={pictureUrl(s.image)} alt="" style={{ width: 72, height: 44, objectFit: 'cover', borderRadius: 6, verticalAlign: 'middle' }} /> <strong>{SLOT_NAMES[s.slot]}</strong> {s.caption}
                </span>
                <Button variant="ghost" disabled={busy} onClick={() => void run(async () => { await ownerDeleteSlot(s.id); void removePicture(s.image); return 'Removed.'; })}>Remove</Button>
              </li>
            ))}
          </ul>
          {slotDraft ? (
            <form className="ann__form" onSubmit={(e) => { e.preventDefault(); if (!slotDraft.image) return setError('Upload a picture first.'); void run(async () => { await ownerSaveSlot({ id: null, slot: slotDraft.slot, order: slots.filter((x) => x.slot === slotDraft.slot).length, image: slotDraft.image as string, link: slotDraft.link, caption: slotDraft.caption, active: true }); setSlotDraft(null); return 'Slot added.'; }); }}>
              <SelectField label="Where it appears" value={slotDraft.slot} onChange={(e) => setSlotDraft({ ...slotDraft, slot: e.target.value as SlotKind })}>
                {(Object.keys(SLOT_NAMES) as SlotKind[]).map((k) => (<option key={k} value={k}>{SLOT_NAMES[k]}</option>))}
              </SelectField>
              <PictureField label="Picture" path={slotDraft.image} onChange={(p) => setSlotDraft({ ...slotDraft, image: p })} onError={setError} />
              <TextField label="Link (optional)" value={slotDraft.link} onChange={(e) => setSlotDraft({ ...slotDraft, link: e.target.value })} />
              <TextField label="Caption (optional)" value={slotDraft.caption} maxLength={80} onChange={(e) => setSlotDraft({ ...slotDraft, caption: e.target.value })} />
              <div className="ann__actions">
                <Button type="submit" disabled={busy}>Add slot</Button>
                <Button variant="secondary" disabled={busy} onClick={() => setSlotDraft(null)}>Cancel</Button>
              </div>
              <p className="text-secondary text-small">Adding an entrance, top or footer picture replaces the one you have.</p>
            </form>
          ) : (
            <div className="ann__actions"><Button onClick={() => { setError(null); setSlotDraft({ slot: 'top', image: null, link: '', caption: '' }); }}>Add a slot</Button></div>
          )}
        </>
      )}

      {tab === 'orders' && (
        <>
          {orders.length === 0 && <p className="text-secondary">No orders yet.</p>}
          <ul className="sec-list">
            {orders.map((o) => (
              <li key={o.id} className="sec-item sec-item--col">
                <div>
                  <strong>{o.product}</strong> · {o.price} FP · <em>{o.status}</em>
                  <div className="text-secondary text-small">{o.username} · {o.phone || 'no number'} · {o.place} · {stamp.format(new Date(o.createdAt))}</div>
                </div>
                {o.status === 'pending' && (
                  <div className="ann__actions">
                    <Button variant="secondary" disabled={busy} onClick={() => void run(async () => { await setFpOrderStatus(o.id, 'fulfilled'); return 'Marked delivered.'; })}>Mark delivered</Button>
                    {owner && (
                      <Button variant="ghost" disabled={busy} onClick={() => { if (window.confirm('Cancel this order? If the challenge is still running the Friend Points are given back; after it ends they have already expired and nothing is refunded.')) void run(async () => { const r = await setFpOrderStatus(o.id, 'cancelled'); return r === 'cancelled_refunded' ? 'Cancelled. The Friend Points were given back.' : 'Cancelled. The challenge has ended, so there were no Friend Points to give back.'; }); }}>Cancel order</Button>
                    )}
                  </div>
                )}
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
