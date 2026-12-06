import { useCallback, useEffect, useId, useRef, useState } from 'react';
import type { CSSProperties } from 'react';
import { useAuth } from '../../features/authentication';
import { validatePhone } from '../../features/authentication/validation';
import { listDeliveryLocations } from '../../features/delivery';
import type { DeliveryLocation } from '../../features/delivery';
import { refreshFp } from '../../features/find-a-friend';
import { buyProduct, getStoreView } from '../../features/fp-store';
import type { StoreProduct, StoreSlot, StoreView } from '../../features/fp-store';
import { navigate } from '../../core/router';
import { pictureUrl } from '../../services/pictures';
import { playCoin, playTap } from '../../services/sound';
import { Button, Loading, Modal, SelectField, TextField } from '../../shared/components';
import './fp-store.css';

/** Products are shown in an endless loop, each pass in a different order. The database never holds a product twice. */
function shuffled<T>(items: T[]): T[] {
  const copy = items.slice();
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

const MAX_PASSES = 30;

type Cell = { kind: 'product'; key: string; product: StoreProduct } | { kind: 'wide' | 'box'; key: string; slot: StoreSlot };

function timeLeft(ms: number): string {
  const minutes = Math.max(1, Math.floor(ms / 60_000));
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  if (hours < 48) return `${hours} h ${minutes % 60} min`;
  return `${Math.floor(hours / 24)} days ${hours % 24} h`;
}

function SlotImage({ slot, className }: { slot: StoreSlot; className: string }) {
  const img = <img src={pictureUrl(slot.image)} alt={slot.caption} loading="lazy" decoding="async" />;
  return slot.link ? (
    <a className={className} href={slot.link} target="_blank" rel="noopener noreferrer sponsored">
      {img}
      {slot.caption && <span>{slot.caption}</span>}
    </a>
  ) : (
    <div className={className}>
      {img}
      {slot.caption && <span>{slot.caption}</span>}
    </div>
  );
}

/**
 * The Friend Points store: full screen, with the rest of the app hidden. It has its own entrance, an endless loop of products
 * with no categories, tap-to-expand, NEW and SOLD OUT labels, and sponsor slots. Only products the owner has released appear.
 */
export default function FpStorePage() {
  const { status, profile, updateDetails } = useAuth();
  const [view, setView] = useState<StoreView | null>(null);
  const [error, setError] = useState(false);
  const [intro, setIntro] = useState(true);
  const [passes, setPasses] = useState<StoreProduct[][]>([]);
  const [now, setNow] = useState(() => Date.now());
  const [picked, setPicked] = useState<StoreProduct | null>(null);
  const [places, setPlaces] = useState<DeliveryLocation[]>([]);
  const [placeId, setPlaceId] = useState('');
  const [phone, setPhone] = useState('');
  const [busy, setBusy] = useState(false);
  const [buyError, setBuyError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const sentinel = useRef<HTMLDivElement>(null);
  const titleId = useId();

  const load = useCallback(async () => {
    try {
      const v = await getStoreView();
      setView(v);
      setPasses((old) => (old.length > 0 ? old : v.products.length > 0 ? [shuffled(v.products), shuffled(v.products)] : []));
      setError(false);
    } catch (err) {
      console.error('[fp-store] load', err);
      setError(true);
    }
  }, []);

  useEffect(() => {
    if (status === 'signed-in') void load();
  }, [status, load]);

  useEffect(() => {
    void listDeliveryLocations()
      .then((p) => {
        setPlaces(p);
        setPlaceId((cur) => cur || p[0]?.id || '');
      })
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => window.clearInterval(t);
  }, []);

  // The entrance plays once, then the store appears. Tapping skips it. Reduced-motion users get a very short one.
  useEffect(() => {
    if (!view?.open) return;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const t = window.setTimeout(() => setIntro(false), reduced ? 600 : 2600);
    return () => window.clearTimeout(t);
  }, [view?.open]);

  // Near the bottom, add another pass in a new order: the loop never ends.
  useEffect(() => {
    const el = sentinel.current;
    if (!el || !view || view.products.length === 0 || typeof IntersectionObserver === 'undefined') return;
    const products = view.products;
    const io = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting)) setPasses((old) => (old.length >= MAX_PASSES ? old : [...old, shuffled(products)]));
    }, { rootMargin: '800px' });
    io.observe(el);
    return () => io.disconnect();
  }, [view, intro]);

  function back() {
    playTap();
    navigate('/rewards');
  }

  if (status === 'loading') return <div className="fps"><Loading label="Opening" /></div>;
  if (status !== 'signed-in') {
    return (
      <div className="fps fps--plain">
        <h1>Friend Points store</h1>
        <p>Sign in to see the store.</p>
        <Button to="/profile">Go to Profile</Button>
      </div>
    );
  }
  if (error) {
    return (
      <div className="fps fps--plain">
        <h1>Friend Points store</h1>
        <p>We couldn't open the store. Check your connection and try again. If this keeps happening, the latest database update may not have been run.</p>
        <Button onClick={() => void load()}>Try again</Button>
        <Button variant="secondary" onClick={back}>Back to Rewards</Button>
      </div>
    );
  }
  if (!view) return <div className="fps"><Loading label="Opening the store" /></div>;
  if (!view.open) {
    return (
      <div className="fps fps--plain">
        <h1>Friend Points store</h1>
        <p>The store opens while a Find Your Friend challenge is running. Check back soon.</p>
        <Button onClick={back}>Back to Rewards</Button>
      </div>
    );
  }

  const style = { '--fps-primary': view.primary, '--fps-accent': view.accent } as CSSProperties;
  const slot = (kind: StoreSlot['slot']) => view.slots.find((s) => s.slot === kind);
  const entrance = slot('entrance');
  const top = slot('top');
  const footer = slot('footer');
  const wides = view.slots.filter((s) => s.slot === 'wide');
  const boxes = view.slots.filter((s) => s.slot === 'box');
  const snacktic = view.sponsorMode === 'snacktic';
  const left = Date.parse(view.endsAt) - now;

  const cells: Cell[] = [];
  let count = 0;
  passes.forEach((pass, pi) => {
    pass.forEach((product) => {
      cells.push({ kind: 'product', key: `${pi}-${product.id}`, product });
      count += 1;
      if (boxes.length > 0 && count % 7 === 0) cells.push({ kind: 'box', key: `b${pi}-${count}`, slot: boxes[(count / 7 - 1) % boxes.length] });
      if (wides.length > 0 && count % 6 === 0) cells.push({ kind: 'wide', key: `w${pi}-${count}`, slot: wides[(count / 6 - 1) % wides.length] });
    });
  });

  async function buy() {
    if (!picked) return;
    setBusy(true);
    setBuyError(null);
    try {
      if (!placeId) throw new Error('Delivery is not available right now.');
      if (!profile?.phone) {
        const problem = validatePhone(phone, true);
        if (problem) throw new Error(problem);
        const saved = await updateDetails({ phone: phone.trim() });
        if (!saved.ok) throw new Error(saved.message);
      }
      await buyProduct(picked.id, placeId);
      playCoin();
      setNotice(`Order placed for "${picked.name}"! A Snacktic agent will message you on WhatsApp to arrange delivery.`);
      setPicked(null);
      await load();
      refreshFp();
    } catch (err) {
      setBuyError(err instanceof Error ? err.message : 'Something went wrong.');
    }
    setBusy(false);
  }

  const price = picked?.price ?? 0;
  const haveAll = picked ? picked.mine >= view.limitPerProduct : false;
  const cantAfford = picked ? view.balance < price : false;
  const buyLabel = !picked ? '' : picked.soldOut ? 'Sold out' : haveAll ? 'You have this' : cantAfford ? `Need ${(price - view.balance).toLocaleString()} more FP` : `Get it for ${price.toLocaleString()} FP`;

  return (
    <div className="fps" style={style}>
      {intro && (
        <button type="button" className="fps-intro" onClick={() => setIntro(false)} aria-label="Skip the opening">
          {entrance && <img className="fps-intro__img" src={pictureUrl(entrance.image)} alt="" />}
          <span className="fps-intro__shade" />
          <span className="fps-intro__text">
            <small>Sponsored by</small>
            <strong>{view.sponsorName}</strong>
            <em>Friend Points store</em>
          </span>
        </button>
      )}

      <header className="fps-bar">
        <button type="button" className="fps-back" onClick={back}>← Rewards</button>
        <div className="fps-bar__fp">
          <strong>{view.balance.toLocaleString()} FP</strong>
          <span>{left > 0 ? `ends in ${timeLeft(left)}` : 'ended'}</span>
        </div>
      </header>

      <main className="fps-main">
        {notice && <p className="fps-notice" role="status">{notice}</p>}
        <p className="fps-expiry">Friend Points expire the moment the challenge ends.</p>

        {top ? <SlotImage slot={top} className="fps-top" /> : snacktic && <div className="fps-top fps-top--brand"><strong>Snacktic</strong><span>Good snacks, good moments.</span></div>}

        {view.products.length === 0 ? (
          <p className="fps-empty">New products are coming soon. You will get a notification when they land.</p>
        ) : (
          <div className="fps-grid">
            {cells.map((cell) =>
              cell.kind === 'product' ? (
                <button key={cell.key} type="button" className="fps-card" onClick={() => { playTap(); setBuyError(null); setNotice(null); setPicked(cell.product); }}>
                  <span className="fps-card__img">
                    {cell.product.image ? <img src={pictureUrl(cell.product.image)} alt="" loading="lazy" decoding="async" /> : <b>{cell.product.name.slice(0, 1)}</b>}
                    {cell.product.isNew && !cell.product.soldOut && <i className="fps-tag fps-tag--new">NEW</i>}
                    {cell.product.soldOut && <i className="fps-tag fps-tag--sold">SOLD OUT</i>}
                  </span>
                  <span className="fps-card__name">{cell.product.name}</span>
                  <span className="fps-card__price">{cell.product.price.toLocaleString()} FP{cell.product.left !== null && !cell.product.soldOut ? ` · ${cell.product.left} left` : ''}</span>
                </button>
              ) : (
                <SlotImage key={cell.key} slot={cell.slot} className={cell.kind === 'wide' ? 'fps-wide' : 'fps-box'} />
              ),
            )}
          </div>
        )}
        <div ref={sentinel} aria-hidden="true" />

        {footer ? <SlotImage slot={footer} className="fps-footer" /> : snacktic && <div className="fps-footer fps-footer--brand">Snacktic · Good snacks, good moments.</div>}
        <p className="fps-fine">Sponsored by {view.sponsorName}. Orders are delivered in school.</p>
      </main>

      <Modal open={picked !== null} onClose={() => setPicked(null)} labelledBy={titleId}>
        {picked && (
          <div className="buy-sheet fps-sheet">
            {picked.image && <img className="fps-sheet__img" src={pictureUrl(picked.image)} alt="" />}
            <h2 id={titleId}>{picked.name}</h2>
            {picked.description && <p className="reward-details__text">{picked.description}</p>}
            <p>
              <strong>{price.toLocaleString()} FP</strong> · you have {view.balance.toLocaleString()} FP
              {!cantAfford && <> and will have {(view.balance - price).toLocaleString()} left</>}
            </p>
            {picked.left !== null && !picked.soldOut && <p className="text-small"><strong>Only {picked.left} left</strong></p>}
            {!picked.soldOut && !haveAll && !cantAfford && (
              <>
                <p className="delivery-note"><strong>Delivery is only available at: {places.length > 0 ? places.map((p) => p.name).join(', ') : 'no places right now'}.</strong></p>
                {places.length > 1 && (
                  <SelectField label="Deliver to" value={placeId} onChange={(e) => setPlaceId(e.target.value)}>
                    {places.map((p) => (<option key={p.id} value={p.id}>{p.name}</option>))}
                  </SelectField>
                )}
                {profile?.phone ? (
                  <p className="text-secondary">A Snacktic agent will message you on WhatsApp ({profile.phone}) to arrange delivery.</p>
                ) : (
                  <TextField label="WhatsApp number" type="tel" inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} maxLength={25} autoComplete="tel" hint="Start with 0 or +234." />
                )}
              </>
            )}
            {buyError && <p className="form-error" role="alert">{buyError}</p>}
            <div className="buy-sheet__actions">
              <Button disabled={busy || picked.soldOut || haveAll || cantAfford} onClick={() => void buy()}>{busy ? 'Ordering…' : buyLabel}</Button>
              <Button variant="secondary" onClick={() => setPicked(null)}>Close</Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
