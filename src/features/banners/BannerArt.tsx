import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { bannerCss } from '../../pages/profile/profileLook';
import { animSlug, bannerInfo, isAnimBanner } from './catalog';
import './banners.css';

const calm = (): boolean => typeof window !== 'undefined' && !!window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Animated banner picture. It only starts when it is on screen, and never at app start. */
export function BannerArt({ slug, play = true }: { slug: string; play?: boolean }) {
  const box = useRef<HTMLDivElement>(null);
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    const el = box.current;
    if (!el || typeof IntersectionObserver === 'undefined') { setSeen(true); return; }
    const io = new IntersectionObserver(([e]) => setSeen(!!e?.isIntersecting));
    io.observe(el);
    return () => io.disconnect();
  }, []);
  const still = calm();
  return (
    <div ref={box} className="bn-art" data-still={still ? '1' : undefined}>
      <img className="bn-art__pic" src={`/banners/${slug}.jpg`} alt="" loading="lazy" draggable={false} />
      {play && seen && !still && <iframe className="bn-art__frame" src={`/banners/${slug}.html`} title={bannerInfo(slug).name} sandbox="allow-scripts" tabIndex={-1} aria-hidden="true" />}
    </div>
  );
}

/** The strip at the top of a profile. Tap it to see the banner alone, in front of everything. */
export function BannerStrip({ banner, name, className }: { banner: string | null | undefined; name: string; className: string }) {
  const [open, setOpen] = useState(false);
  const anim = isAnimBanner(banner);
  return (
    <>
      <div className={`${className} bn-box${anim ? ' bn-strip' : ''}`} style={anim ? undefined : { background: bannerCss(banner, name) }}>
        {anim && banner && <BannerArt slug={animSlug(banner)} />}
        <button type="button" className="bn-tap" aria-label="View banner" onClick={() => setOpen(true)} />
      </div>
      {open && <BannerViewer banner={banner} name={name} onClose={() => setOpen(false)} />}
    </>
  );
}

/** The whole banner at its real shape (3 wide to 1 tall), on a dark sheet over the page. */
export function BannerViewer({ banner, name, onClose }: { banner: string | null | undefined; name: string; onClose: () => void }) {
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [onClose]);
  const anim = isAnimBanner(banner);
  return createPortal(
    <div className="bn-view" role="dialog" aria-modal="true" aria-label="Banner" onClick={onClose}>
      <div className="bn-view__box" style={anim ? undefined : { background: bannerCss(banner, name) }} onClick={(e) => e.stopPropagation()}>
        {anim && banner && <BannerArt slug={animSlug(banner)} />}
      </div>
      <button type="button" className="bn-view__x" aria-label="Close" onClick={onClose}>✕</button>
    </div>,
    document.body,
  );
}
