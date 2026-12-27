import { useCallback, useEffect, useState } from 'react';
import { Button, Loading } from '../../shared/components';
import { toast } from '../../shared/toast';
import { getBalance, notifyPointsChanged, POINTS_CHANGED_EVENT } from '../points';
import { saveLook } from '../../pages/profile/profileLook';
import { buyBanner, listShopBanners } from './bannerService';
import type { ShopBanner } from './bannerService';
import { BannerArt, BannerViewer } from './BannerArt';
import { bannerInfo } from './catalog';
import './banners.css';

const dateText = (iso: string): string => new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });

/** Banners for sale in Rewards. Tap one to preview it; only one plays at a time. */
export function BannerShop({ userId }: { userId: string }) {
  const [list, setList] = useState<ShopBanner[] | null>(null);
  const [live, setLive] = useState<string | null>(null);
  const [full, setFull] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [balance, setBalance] = useState(0);

  const load = useCallback(async () => { setList(await listShopBanners()); }, []);
  useEffect(() => { void load(); }, [load]);
  useEffect(() => {
    const read = () => { void getBalance().then(setBalance).catch(() => undefined); };
    read();
    window.addEventListener(POINTS_CHANGED_EVENT, read);
    return () => window.removeEventListener(POINTS_CHANGED_EVENT, read);
  }, []);

  useEffect(() => {
    if (!list || typeof IntersectionObserver === 'undefined') return;
    const io = new IntersectionObserver((entries) => {
      const best = entries.filter((e) => e.isIntersecting).sort((a, b) => b.intersectionRatio - a.intersectionRatio)[0];
      const slug = best?.target.getAttribute('data-slug');
      if (slug) setLive(slug);
    }, { threshold: [0.6, 0.9] });
    document.querySelectorAll('.bn-card[data-slug]').forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, [list]);

  async function buy(b: ShopBanner) {
    setBusy(b.slug);
    try { await buyBanner(b.slug); notifyPointsChanged(); toast(`${bannerInfo(b.slug).name} is yours`, 'ok'); await load(); } catch (e) { toast(e instanceof Error ? e.message : 'Could not buy it.', 'bad'); }
    setBusy(null);
  }
  async function use(b: ShopBanner) {
    setBusy(b.slug);
    const problem = await saveLook(userId, { banner: `anim:${b.slug}` });
    setBusy(null);
    if (problem) toast(problem, 'bad'); else toast('Banner set', 'ok');
  }

  if (list === null) return <Loading />;
  if (list.length === 0) return null;
  return (
    <section className="bn-shop" aria-label="Banners">
      <h2>Banners</h2>
      <p className="text-secondary">Moving pictures for the top of your profile. You keep them for good.</p>
      <div className="bn-grid">
        {list.map((b) => {
          const info = bannerInfo(b.slug);
          const playing = live === b.slug;
          return (
            <article key={b.slug} className="bn-card" data-slug={b.slug}>
              <div className="bn-card__pic">
                <BannerArt slug={b.slug} play={playing} />
                {!playing && <button type="button" className="bn-card__play" onClick={() => setLive(b.slug)}>Preview</button>}
                {playing && <button type="button" className="bn-tap" aria-label="View full banner" onClick={() => setFull(b.slug)} />}
              </div>
              <div className="bn-card__row">
                <div>
                  <strong>{info.name}</strong>
                  <span className={`bn-rare bn-rare--${b.rarity}`}>{b.rarity}</span>
                </div>
                <div className="bn-card__meta text-secondary">
                  {b.left !== null && <span>{b.left} left</span>}
                  {b.endsAt && <span>Until {dateText(b.endsAt)}</span>}
                </div>
              </div>
              {b.owned
                ? <Button variant="secondary" disabled={busy === b.slug} onClick={() => void use(b)}>Use on my profile</Button>
                : <Button disabled={busy === b.slug || balance < b.price} onClick={() => void buy(b)}>{b.price === 0 ? 'Get it free' : `Buy for ${b.price.toLocaleString()} points`}</Button>}
            </article>
          );
        })}
      </div>
      {full && <BannerViewer banner={`anim:${full}`} name="" onClose={() => setFull(null)} />}
    </section>
  );
}
