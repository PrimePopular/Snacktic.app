import { useEffect, useState } from 'react';
import { Button, CheckboxField, Loading, TextField } from '../../shared/components';
import { BannerArt, BannerViewer, bannerInfo, ownerBannerList, ownerSetBanner } from '../../features/banners';
import type { OwnerBanner, Rarity } from '../../features/banners';

const day = (iso: string | null): string => (iso ? iso.slice(0, 10) : '');
const toIso = (d: string, end: boolean): string | null => (d ? new Date(`${d}T${end ? '23:59:59' : '00:00:00'}`).toISOString() : null);

function Row({ b, onSaved }: { b: OwnerBanner; onSaved: () => void }) {
  const [price, setPrice] = useState(String(b.price));
  const [rarity, setRarity] = useState<Rarity>(b.rarity);
  const [stock, setStock] = useState(b.stock === null ? '' : String(b.stock));
  const [starts, setStarts] = useState(day(b.startsAt));
  const [ends, setEnds] = useState(day(b.endsAt));
  const [active, setActive] = useState(b.active);
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const [watch, setWatch] = useState(false);
  async function save() {
    setBusy(true); setMsg('');
    try {
      await ownerSetBanner({ slug: b.slug, price: Math.max(0, Math.floor(Number(price) || 0)), rarity, stock: stock.trim() === '' ? null : Math.max(0, Math.floor(Number(stock) || 0)), starts: toIso(starts, false), ends: toIso(ends, true), active });
      setMsg('Saved'); onSaved();
    } catch (e) { setMsg(e instanceof Error ? e.message : 'Could not save.'); }
    setBusy(false);
  }
  return (
    <div className="bn-adm__row">
      <strong>{bannerInfo(b.slug).name} <span className="text-secondary">({b.sold} sold)</span></strong>
      <div className="bn-adm__pic">
        <BannerArt slug={b.slug} play={false} />
        <button type="button" className="bn-tap" aria-label={`Watch ${bannerInfo(b.slug).name}`} onClick={() => setWatch(true)} />
      </div>
      {watch && <BannerViewer banner={`anim:${b.slug}`} name="" onClose={() => setWatch(false)} />}
      <div className="bn-adm__grid">
        <TextField label="Price (points)" type="number" value={price} onChange={(e) => setPrice(e.target.value)} />
        <TextField label="Limit (empty = unlimited)" type="number" value={stock} onChange={(e) => setStock(e.target.value)} />
        <TextField label="On sale from" type="date" value={starts} onChange={(e) => setStarts(e.target.value)} />
        <TextField label="Ends on" type="date" value={ends} onChange={(e) => setEnds(e.target.value)} />
        <label className="field"><span className="field__label">Rarity</span>
          <select value={rarity} onChange={(e) => setRarity(e.target.value as Rarity)}>
            <option value="common">Common</option><option value="rare">Rare</option><option value="epic">Epic</option><option value="legendary">Legendary</option>
          </select>
        </label>
      </div>
      <CheckboxField checked={active} onChange={(e) => setActive(e.target.checked)}>In the shop</CheckboxField>
      <div><Button disabled={busy} onClick={() => void save()}>Save</Button> {msg && <span role="status">{msg}</span>}</div>
    </div>
  );
}

/** Owner only: price, rarity, limit and dates for each animated banner. Ended banners vanish from the shop; people keep what they bought. */
export function BannersAdminPage() {
  const [list, setList] = useState<OwnerBanner[] | null>(null);
  const [error, setError] = useState('');
  const load = () => { ownerBannerList().then(setList, (e: unknown) => { setError(e instanceof Error ? e.message : 'Could not load.'); setList([]); }); };
  useEffect(load, []);
  if (list === null) return <Loading />;
  return (
    <div className="bn-adm">
      <p className="text-secondary">Every banner starts switched off. Set the numbers, tick "In the shop", and save.</p>
      {error && <p className="form-error" role="alert">{error}</p>}
      {list.map((b) => <Row key={b.slug + b.price + b.sold + String(b.active)} b={b} onSaved={load} />)}
    </div>
  );
}
