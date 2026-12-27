import { useEffect, useRef, useState } from 'react';
import type { CSSProperties } from 'react';
import { useAuth } from '../authentication';
import { isDatabaseConfigured } from '../../services/database';
import { listDeliveryLocations } from '../delivery/deliveryService';
import type { DeliveryLocation } from '../delivery/deliveryService';
import { notifyPointsChanged } from '../points/pointsService';
import { pictureUrl } from '../../services/pictures';
import { Button, HoldButton, SelectField } from '../../shared/components';
import { PxIcon } from './PxIcon';
import { usePageVisit } from '../badges';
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
  const [stage, setStage] = useState<'intro' | 'main'>('intro');
  const [leaving, setLeaving] = useState(false);
  const introTimer = useRef<number | undefined>(undefined);
  usePageVisit(open && !preview ? 'page-x' : null);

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
    setStage('intro');
    setLeaving(false);
    window.clearTimeout(introTimer.current);
    introTimer.current = window.setTimeout(() => setStage('main'), 3200);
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
    window.clearTimeout(introTimer.current);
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
      {open && (
        <div className="pxs" role="dialog" aria-modal="true" aria-labelledby="px-title">
          {stage === 'intro' && (
            <button type="button" className="pxs-intro" onClick={() => setStage('main')} aria-label="Skip the opening">
              <span className="pxs-intro__rays" aria-hidden="true" />
              <span className="pxs-intro__orb" aria-hidden="true">X</span>
              <span className="pxs-intro__text">
                <small>You found</small>
                <strong>Page X</strong>
                <em>Not everyone does.</em>
              </span>
            </button>
          )}
          {stage === 'main' && <Celebrate key="px-open" />}
          <div className="pxs-scroll">
            <header className="pxs-hero">
              <span className="pxs-hero__mark" aria-hidden="true">X</span>
              {Array.from({ length: 14 }, (_, i) => (<i key={i} style={{ '--i': i } as CSSProperties} aria-hidden="true" />))}
              <div className="pxs-hero__text">
                <small>{done ? 'Enjoy it' : 'Loyalty reward'}</small>
                <h2 id="px-title">{done ? 'Your loyalty paid off.' : `Page X${preview ? ' (preview)' : ''}`}</h2>
                <p>{done ? 'Thank you for being one of ours.' : 'You kept coming back, so this is our thank you. Everything here is half price, for you only.'}</p>
                {!done && (
                  <div className="pxs-hero__chips">
                    <span className="pxs-chip pxs-chip--green">Half price</span>
                    <span className="pxs-chip pxs-chip--orange">Pick only one</span>
                    <span className="pxs-chip pxs-chip--cream">Gone when you leave</span>
                  </div>
                )}
              </div>
            </header>
            <div className="pxs-body">
              {done && (
                <div className="pxs-done" role="status">
                  <p>{done}</p>
                  {doneUrl && <a className="pxs-done__link" href={doneUrl} target="_blank" rel="noopener noreferrer">Open it</a>}
                </div>
              )}
              {error && <p className="form-error" role="alert">{error}</p>}
              {!done && items === null && !error && <p className="pxs-note">Opening the shelves…</p>}
              {!done && items !== null && items.length === 0 && <p className="pxs-note">Nothing on the shelves right now.</p>}
              {!done && items !== null && items.length > 0 && (
                <>
                  <p className="pxs-note"><strong>Choose one.</strong> You only get one pick, so choose what you really want.</p>
                  <ul className="pxs-grid">
                    {items.map((item, i) => (
                      <li key={item.id} style={{ '--i': i } as CSSProperties}>
                        <button
                          type="button"
                          className={`pxs-card${picked?.id === item.id ? ' is-picked' : ''}${picked && picked.id !== item.id ? ' is-other' : ''}`}
                          aria-pressed={picked?.id === item.id}
                          onClick={() => { setPicked(item); setError(null); }}
                        >
                          <span className="pxs-card__img">
                            {item.image ? <img src={pictureUrl(item.image)} alt="" loading="lazy" /> : <b>{item.name.slice(0, 1)}</b>}
                            <em className="pxs-card__half">Half price</em>
                            {picked?.id === item.id && <em className="pxs-card__yours">Your pick</em>}
                          </span>
                          <span className="pxs-card__name">{item.name}</span>
                          <span className="pxs-card__price"><b>{item.price}</b> points <s>{item.regularPrice}</s></span>
                        </button>
                      </li>
                    ))}
                  </ul>
                </>
              )}
              <div className="pxs-leave">
                {leaving ? (
                  <>
                    <p>Leave Page X? {done ? '' : 'It will be gone until you earn your way back.'}</p>
                    <Button variant="secondary" onClick={close}>Yes, leave</Button>
                    <Button variant="ghost" onClick={() => setLeaving(false)}>Stay</Button>
                  </>
                ) : (
                  <Button variant="secondary" onClick={() => (done ? close() : setLeaving(true))}>{done ? 'Close' : 'Leave Page X'}</Button>
                )}
              </div>
            </div>
          </div>
          {!done && picked && (
            <div className="pxs-dock">
              <div className="pxs-dock__row">
                {picked.image && <img src={pictureUrl(picked.image)} alt="" />}
                <span><strong>{picked.name}</strong><small>{picked.price} points <s>{picked.regularPrice}</s></small></span>
              </div>
              {picked.kind === 'physical' && (
                <SelectField label="Deliver to" value={place} onChange={(e) => setPlace(e.target.value)}>
                  <option value="">Choose a place</option>
                  {places.map((p) => (<option key={p.id} value={p.id}>{p.name}</option>))}
                </SelectField>
              )}
              {needsPhone && <p className="form-error">Add your WhatsApp number in Profile first.</p>}
              {preview ? (
                <p className="pxs-note">Preview only. Nothing can be bought here.</p>
              ) : (
                <HoldButton busy={busy} disabled={needsPhone || (picked.kind === 'physical' && !place)} onConfirm={() => void buy()}>
                  {busy ? 'Getting it…' : 'Hold to make it yours'}
                </HoldButton>
              )}
              <Button variant="ghost" onClick={() => { setPicked(null); setError(null); }}>Choose a different one</Button>
            </div>
          )}
          {done && <Celebrate key="px-done" />}
        </div>
      )}
    </>
  );
}
