import { useEffect, useState } from 'react';
import { useAuth } from '../authentication';
import { isDatabaseConfigured } from '../../services/database';
import { listDeliveryLocations } from '../delivery/deliveryService';
import type { DeliveryLocation } from '../delivery/deliveryService';
import { notifyPointsChanged } from '../points/pointsService';
import { pictureUrl } from '../../services/pictures';
import { Button, HoldButton, Modal, SelectField } from '../../shared/components';
import { PxIcon } from './PxIcon';
import { Celebrate } from '../../shared/components';
import { buyFromMarket, getMarket, ownerPreview, pageXAppear, trackPageX } from './pageXService';
import type { MarketItem } from './pageXService';
import './page-x.css';

const previewListeners = new Set<() => void>();
/** The owner's test button: shows the icon, and a market that cannot buy. Changes nothing. */
export function requestPageXPreview(): void {
  previewListeners.forEach((l) => l());
}

/**
 * Page X on every screen: counts logins and time spent, and shows the small floating icon when the student's invisible meter is
 * full. The icon lives only in memory: refresh the page or leave the app and it is gone (the database brings it back later).
 */
export function PageXLauncher() {
  const { status, profile } = useAuth();
  const signedIn = status === 'signed-in';
  const [visible, setVisible] = useState(false);
  const [preview, setPreview] = useState(false);
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<MarketItem[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [picked, setPicked] = useState<MarketItem | null>(null);
  const [places, setPlaces] = useState<DeliveryLocation[]>([]);
  const [place, setPlace] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<string | null>(null);
  const [doneUrl, setDoneUrl] = useState<string | null>(null);

  // Login for the day, then time on the platform (a beat every 5 minutes while the app is on screen).
  useEffect(() => {
    if (!signedIn || !isDatabaseConfigured) return;
    trackPageX('login');
    void pageXAppear().then((yes) => { if (yes) setVisible(true); });
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') trackPageX('time');
    }, 5 * 60_000);
    return () => window.clearInterval(timer);
  }, [signedIn]);

  useEffect(() => {
    const listener = () => { setPreview(true); setVisible(true); };
    previewListeners.add(listener);
    return () => { previewListeners.delete(listener); };
  }, []);

  function openMarket() {
    setOpen(true);
    setItems(null);
    setError(null);
    setPicked(null);
    setDone(null);
    setDoneUrl(null);
    void (preview ? ownerPreview() : getMarket())
      .then(setItems)
      .catch((e: unknown) => setError(e instanceof Error ? e.message : 'Something went wrong.'));
    void listDeliveryLocations().then(setPlaces).catch(() => undefined);
  }

  // Page X is a one-time visit: once it is closed, or the student leaves the app, it is gone until the meter fills again.
  function close() {
    setOpen(false);
    setPreview(false);
    setVisible(false);
  }

  useEffect(() => {
    if (!open) return;
    const onHide = () => {
      if (document.visibilityState === 'hidden') close();
    };
    document.addEventListener('visibilitychange', onHide);
    return () => document.removeEventListener('visibilitychange', onHide);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  async function buy() {
    if (!picked || preview) return;
    setBusy(true);
    setError(null);
    try {
      const result = await buyFromMarket(picked.id, picked.kind === 'physical' ? place : null);
      notifyPointsChanged();
      setVisible(false);
      setPicked(null);
      setItems(null);
      setDone(result.kind === 'digital' ? 'Done! Your link:' : 'Done! A Snacktic agent will message you on WhatsApp to arrange delivery.');
      setDoneUrl(result.kind === 'digital' && /^https?:\/\//.test(result.url) ? result.url : null);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Something went wrong.');
    }
    setBusy(false);
  }

  if (!visible && !open) return null;
  const needsPhone = picked?.kind === 'physical' && !profile?.phone;

  return (
    <>
      {visible && !open && (
        <PxIcon onOpen={openMarket} />
      )}
      <Modal open={open} onClose={close} labelledBy="px-title">
        <div className="px-market">
          {open && !done && <Celebrate key={String(open)} />}
          <header className="px-hero">
            <h2 id="px-title">Page X{preview ? ' (preview)' : ''}</h2>
            <p>A page you will not find anywhere else. Half price, just for you. Close it and it is gone.</p>
          </header>
          {done && <p role="status">{done}{doneUrl && <> <a href={doneUrl} target="_blank" rel="noopener noreferrer">Open</a></>}</p>}
          {error && <p className="form-error" role="alert">{error}</p>}
          {!done && items === null && !error && <p className="text-secondary">Loading…</p>}
          {!done && items !== null && items.length === 0 && <p className="text-secondary">Nothing here right now.</p>}
          {!done && items !== null && !picked && (
            <ul className="px-list">
              {items.map((item) => (
                <li key={item.id}>
                  <button type="button" className="px-item" style={{ width: '100%', textAlign: 'left' }} onClick={() => { setPicked(item); setError(null); }}>
                    {item.image && <img src={pictureUrl(item.image)} alt="" loading="lazy" />}
                    <span className="px-item__body">
                      <strong>{item.name}</strong>
                      <span className="px-price">{item.price} points</span>
                      <span className="px-was">{item.regularPrice}</span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          {!done && picked && (
            <div className="px-buy">
              <strong>{picked.name}</strong>
              {picked.description && <p>{picked.description}</p>}
              <p><span className="px-price">{picked.price} points</span> <span className="px-was">{picked.regularPrice}</span></p>
              {picked.kind === 'physical' && (
                <SelectField label="Deliver to" value={place} onChange={(e) => setPlace(e.target.value)}>
                  <option value="">Choose a place</option>
                  {places.map((p) => (<option key={p.id} value={p.id}>{p.name}</option>))}
                </SelectField>
              )}
              {needsPhone && <p className="form-error">Add your WhatsApp number in Profile first.</p>}
              {preview ? (
                <p className="text-secondary">Preview only. Nothing can be bought here.</p>
              ) : (
                <HoldButton busy={busy} disabled={needsPhone || (picked.kind === 'physical' && !place)} onConfirm={() => void buy()}>
                  {busy ? 'Getting it…' : 'Hold to get it'}
                </HoldButton>
              )}
              <Button variant="ghost" onClick={() => { setPicked(null); setError(null); }}>Back</Button>
            </div>
          )}
          <Button variant="secondary" onClick={close}>Close</Button>
        </div>
      </Modal>
    </>
  );
}
