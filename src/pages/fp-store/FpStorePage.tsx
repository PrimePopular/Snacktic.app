import { useCallback, useEffect, useId, useRef, useState } from 'react';
import type { CSSProperties } from 'react';
import { AdCard, useRotatedAds } from '../../features/ads';
import type { Ad } from '../../features/ads';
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
import { Button, Celebrate, Loading, Modal, SelectField, TextField } from '../../shared/components';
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

/** When Snacktic sponsors the store and the owner has added no banners of their own, these keep every spot alive. An outside sponsor never sees them. */
const BRAND_WIDES = [
  { line: 'Good snacks, good moments.', sub: 'Snacktic' },
  { line: 'Real snacks. Real people.', sub: 'Snacktic' },
  { line: 'New snacks near you!', sub: 'Keep finding friends' },
];
const BRAND_BOXES = ['Good snacks', 'Real people', 'Find a friend'];

/** Counts up to a number, so the balance feels like it is being counted out. Reduced-motion users just see the number. */
function useCountUp(target: number): number {
  const [shown, setShown] = useState(target);
  const from = useRef(target);
  useEffect(() => {
    const reduced = typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced || from.current === target) {
      from.current = target;
      setShown(target);
      return;
    }
    const start = from.current;
    const t0 = performance.now();
    let raf = 0;
    const tick = (t: number) => {
      const k = Math.min(1, (t - t0) / 900);
      const eased = 1 - Math.pow(1 - k, 3);
      setShown(Math.round(start + (target - start) * eased));
      if (k < 1) raf = requestAnimationFrame(tick);
      else from.current = target;
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target]);
  return shown;
}

/** A thin bar showing how close the student is to a product they cannot afford yet. */
function Reach({ price, balance }: { price: number; balance: number }) {
  if (balance >= price || price <= 0) return null;
  const pct = Math.max(4, Math.round((balance / price) * 100));
  return <span className="fps-reach" aria-hidden="true"><i style={{ width: `${pct}%` }} /></span>;
}

type Cell =
  | { kind: 'product'; key: string; product: StoreProduct; n: number }
  | { kind: 'wide' | 'box'; key: string; slot: StoreSlot | null; n: number }
  | { kind: 'ad'; key: string; ad: Ad };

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
 * with no categories, tap-to-expand, NEW and SOLD OUT labels, and sponsor slots. Products show as soon as they are saved.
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
  const [burst, setBurst] = useState(0);
  const liveAds = useRotatedAds('fpstore');
  const sentinel = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const counted = useCountUp(view?.balance ?? 0);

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
  // Snacktic's regular ads appear only while Snacktic sponsors. An outside sponsor replaces everything with their own.
  const ads = snacktic ? liveAds : [];
  const hasWides = wides.length > 0 || snacktic;
  const hasBoxes = boxes.length > 0 || snacktic;
  const fresh = view.products.filter((p) => p.isNew && !p.soldOut).slice(0, 8);

  const cells: Cell[] = [];
  let count = 0;
  passes.forEach((pass, pi) => {
    pass.forEach((product) => {
      cells.push({ kind: 'product', key: `${pi}-${product.id}`, product, n: count });
      count += 1;
      if (hasBoxes && count % 7 === 0) {
        const i = count / 7 - 1;
        cells.push({ kind: 'box', key: `b${pi}-${count}`, slot: boxes.length > 0 ? boxes[i % boxes.length] : null, n: i });
      }
      if (hasWides && count % 6 === 0) {
        const i = count / 6 - 1;
        cells.push({ kind: 'wide', key: `w${pi}-${count}`, slot: wides.length > 0 ? wides[i % wides.length] : null, n: i });
      }
      if (ads.length > 0 && count % 9 === 0) cells.push({ kind: 'ad', key: `a${pi}-${count}`, ad: ads[(count / 9 - 1) % ads.length] });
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
      setBurst((n) => n + 1);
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
      {burst > 0 && <Celebrate key={burst} />}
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

      <div className="fps-bg" aria-hidden="true">
        {(top || entrance) && <img src={pictureUrl((top ?? entrance)!.image)} alt="" decoding="async" />}
        <span className="fps-bg__dots" />
      </div>

      <header className="fps-bar">
        <button type="button" className="fps-back" onClick={back}>← Rewards</button>
        <div className="fps-bar__fp">
          <strong>{view.balance.toLocaleString()} FP</strong>
          <span>{left > 0 ? `ends in ${timeLeft(left)}` : 'ended'}</span>
        </div>
      </header>

      <main className="fps-main">
        {notice && <p className="fps-notice" role="status">{notice}</p>}
        <section className="fps-hero">
          {top && <img className="fps-hero__img" src={pictureUrl(top.image)} alt="" decoding="async" />}
          <span className="fps-hero__shade" />
          <span className="fps-hero__crumbs" aria-hidden="true"><i /><i /><i /><i /><i /><i /></span>
          <div className="fps-hero__body">
            <small>Sponsored by {view.sponsorName}</small>
            <h1>Friend Points store</h1>
            <p className="fps-hero__bal"><strong>{counted.toLocaleString()}</strong> FP to spend</p>
            <div className="fps-hero__chips">
              <span className="fps-chip">{left > 0 ? `Ends in ${timeLeft(left)}` : 'Ended'}</span>
              {left > 0 && left < 24 * 3_600_000 && <span className="fps-chip fps-chip--hot">Ending soon</span>}
            </div>
          </div>
          {top?.link && <a className="fps-hero__link" href={top.link} target="_blank" rel="noopener noreferrer sponsored">{top.caption || 'Visit'}</a>}
          {top && !top.link && top.caption && <span className="fps-hero__caption">{top.caption}</span>}
        </section>

        {fresh.length > 0 && (
          <section aria-label="Just landed">
            <h2 className="fps-h">Just landed</h2>
            <div className="fps-rail">
              {fresh.map((product, i) => (
                <button key={product.id} type="button" className="fps-card fps-card--rail" style={{ '--i': i } as CSSProperties} onClick={() => { playTap(); setBuyError(null); setNotice(null); setPicked(product); }}>
                  <span className="fps-card__img">
                    {product.image ? <img src={pictureUrl(product.image)} alt="" loading="lazy" decoding="async" /> : <b>{product.name.slice(0, 1)}</b>}
                    <i className="fps-tag fps-tag--new">NEW</i>
                  </span>
                  <span className="fps-card__name">{product.name}</span>
                  <span className="fps-card__price">{product.price.toLocaleString()} FP</span>
                  <Reach price={product.price} balance={view.balance} />
                </button>
              ))}
            </div>
          </section>
        )}

        {view.products.length > 0 && <h2 className="fps-h">Everything in the store</h2>}

        {view.products.length === 0 ? (
          <p className="fps-empty">New products are coming soon. You will get a notification when they land.</p>
        ) : (
          <div className="fps-grid">
            {cells.map((cell) =>
              cell.kind === 'product' ? (
                <button key={cell.key} type="button" className="fps-card" style={{ '--i': cell.n % 6 } as CSSProperties} onClick={() => { playTap(); setBuyError(null); setNotice(null); setPicked(cell.product); }}>
                  <span className="fps-card__img">
                    {cell.product.image ? <img src={pictureUrl(cell.product.image)} alt="" loading="lazy" decoding="async" /> : <b>{cell.product.name.slice(0, 1)}</b>}
                    {cell.product.isNew && !cell.product.soldOut && <i className="fps-tag fps-tag--new">NEW</i>}
                    {cell.product.soldOut && <i className="fps-tag fps-tag--sold">SOLD OUT</i>}
                  </span>
                  <span className="fps-card__name">{cell.product.name}</span>
                  <span className="fps-card__price">{cell.product.price.toLocaleString()} FP{cell.product.left !== null && !cell.product.soldOut ? ` · ${cell.product.left} left` : ''}</span>
                  {!cell.product.soldOut && <Reach price={cell.product.price} balance={view.balance} />}
                </button>
              ) : cell.kind === 'ad' ? (
                <div key={cell.key} className="fps-ad"><AdCard ad={cell.ad} /></div>
              ) : cell.slot ? (
                <SlotImage key={cell.key} slot={cell.slot} className={cell.kind === 'wide' ? 'fps-wide' : 'fps-box'} />
              ) : cell.kind === 'wide' ? (
                <div key={cell.key} className={`fps-wide fps-brandwide fps-brandwide--${cell.n % 3}`}>
                  <span className="fps-brand__cookie" aria-hidden="true"><img src="/images/logo-mark.png" alt="" /></span>
                  <span><strong>{BRAND_WIDES[cell.n % BRAND_WIDES.length].line}</strong><em>{BRAND_WIDES[cell.n % BRAND_WIDES.length].sub}</em></span>
                </div>
              ) : (
                <div key={cell.key} className={`fps-box fps-brandbox fps-brandbox--${cell.n % 3}`}>
                  <span className="fps-brand__cookie" aria-hidden="true"><img src="/images/logo-mark.png" alt="" /></span>
                  <strong>{BRAND_BOXES[cell.n % BRAND_BOXES.length]}</strong>
                </div>
              ),
            )}
          </div>
        )}
        <div ref={sentinel} aria-hidden="true" />

        {footer ? <SlotImage slot={footer} className="fps-footer" /> : snacktic && <div className="fps-footer fps-footer--brand"><span className="fps-brand__cookie" aria-hidden="true"><img src="/images/logo-mark.png" alt="" /></span><span><strong>Snacktic</strong> Good snacks, good moments.</span></div>}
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
              <Button busy={busy} disabled={picked.soldOut || haveAll || cantAfford} onClick={() => void buy()}>{busy ? 'Ordering…' : buyLabel}</Button>
              <Button variant="secondary" onClick={() => setPicked(null)}>Close</Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
