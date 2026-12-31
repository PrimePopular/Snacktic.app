import { useCallback, useEffect, useState } from 'react';
import { Button, Loading } from '../../shared/components';
import { SECTIONS, itemDef, ownerSetStyleItem, ownerSetStyleKind, ownerStyleList } from '../../features/styleshop';
import type { OwnerItem, StyleKind } from '../../features/styleshop';

function Row({ it, onSaved }: { it: OwnerItem; onSaved: () => void }) {
  const [price, setPrice] = useState(String(it.price));
  const [stock, setStock] = useState(it.stock === null ? '' : String(it.stock));
  const [active, setActive] = useState(it.active);
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  async function save() {
    setBusy(true); setMsg('');
    try { await ownerSetStyleItem(it.slug, Math.max(0, Math.floor(Number(price) || 0)), stock.trim() === '' ? null : Math.max(0, Math.floor(Number(stock) || 0)), active); setMsg('Saved'); onSaved(); } catch (e) { setMsg(e instanceof Error ? e.message : 'Could not save.'); }
    setBusy(false);
  }
  return (
    <div className="bn-adm__row">
      <strong>{itemDef(it.slug).name} <span className="text-secondary">({it.sold} sold, {it.rarity})</span></strong>
      <div className="bn-adm__grid">
        <label className="field"><span className="field__label">Price (points)</span><input className="field__input" type="number" min={0} value={price} onChange={(e) => setPrice(e.target.value)} /></label>
        <label className="field"><span className="field__label">Limit (empty = unlimited)</span><input className="field__input" type="number" min={0} value={stock} onChange={(e) => setStock(e.target.value)} /></label>
        <label className="field"><span className="field__label">In the shop</span>
          <select className="field__input" value={active ? 'on' : 'off'} onChange={(e) => setActive(e.target.value === 'on')}><option value="on">On sale</option><option value="off">Off</option></select>
        </label>
      </div>
      <Button variant="secondary" disabled={busy} onClick={() => void save()}>Save</Button>
      {msg && <span className="text-small" role="status"> {msg}</span>}
    </div>
  );
}

/** Owner only. Everything students can buy in Rewards > Style: price, limit, and on or off, per item or for a whole section. */
export function StyleShopAdminPage() {
  const [list, setList] = useState<OwnerItem[] | null>(null);
  const [error, setError] = useState('');
  const [kind, setKind] = useState<StyleKind>('theme');
  const load = useCallback(async () => { try { setList(await ownerStyleList()); setError(''); } catch (e) { setError(e instanceof Error ? e.message : 'Could not load.'); setList([]); } }, []);
  useEffect(() => { void load(); }, [load]);
  async function flip(k: StyleKind, on: boolean) {
    if (!window.confirm(on ? 'Put every item in this section on sale?' : 'Take every item in this section out of the shop? People keep what they bought.')) return;
    try { await ownerSetStyleKind(k, on); await load(); } catch (e) { setError(e instanceof Error ? e.message : 'Could not change.'); }
  }
  if (list === null) return <Loading />;
  const rows = list.filter((i) => i.kind === kind);
  const sold = list.reduce((a, i) => a + i.sold, 0);
  return (
    <div className="bn-adm">
      <p className="text-secondary">Students see these in Rewards under the Style tab. Items start on sale at the prices below. {sold} sold so far. Points spent go to the Snacktic account.</p>
      {error && <p className="form-error" role="alert">{error}</p>}
      <div className="ss-chips" role="tablist" aria-label="Sections">
        {SECTIONS.map((s) => <button key={s.kind} type="button" role="tab" aria-pressed={kind === s.kind} onClick={() => setKind(s.kind)}>{s.label}</button>)}
      </div>
      <div className="ss-card__row">
        <Button variant="secondary" onClick={() => void flip(kind, true)}>Turn whole section on</Button>
        <Button variant="secondary" onClick={() => void flip(kind, false)}>Turn whole section off</Button>
      </div>
      {rows.map((it) => <Row key={it.slug} it={it} onSaved={() => void load()} />)}
    </div>
  );
}
