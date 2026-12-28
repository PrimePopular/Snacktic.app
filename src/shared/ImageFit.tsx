import { useEffect, useRef, useState } from 'react';
import type { PointerEvent, WheelEvent } from 'react';
import { createPortal } from 'react-dom';
import './imagefit.css';

/** One picture, shown inside the exact shape it will be used in. Drag to move it, slide to zoom, then Use picture. */
export function ImageFit({ file, aspect, shape = 'rect', title, outWidth, onDone, onCancel }: {
  file: File; aspect: number; shape?: 'rect' | 'circle'; title: string; outWidth: number; onDone: (cropped: File) => void; onCancel: () => void;
}) {
  const [url, setUrl] = useState('');
  const [nat, setNat] = useState<{ w: number; h: number } | null>(null);
  const [zoom, setZoom] = useState(1);
  const [pos, setPos] = useState({ x: 0, y: 0 });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const drag = useRef<{ px: number; py: number; ox: number; oy: number } | null>(null);
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const pinch = useRef<{ d: number; z: number } | null>(null);
  const gap = () => { const [a, b] = [...pointers.current.values()]; return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0; };
  const FW = Math.min(300, Math.max(200, window.innerWidth - 64));
  const FH = Math.round(FW / aspect);

  useEffect(() => {
    const u = URL.createObjectURL(file);
    setUrl(u);
    const img = new Image();
    img.onload = () => setNat({ w: img.naturalWidth, h: img.naturalHeight });
    img.onerror = () => setError('That picture could not be opened. Try another one.');
    img.src = u;
    return () => URL.revokeObjectURL(u);
  }, [file]);

  const base = nat ? Math.max(FW / nat.w, FH / nat.h) : 1;
  const scale = base * zoom;
  const clamp = (x: number, y: number) => {
    if (!nat) return { x: 0, y: 0 };
    return { x: Math.min(0, Math.max(FW - nat.w * scale, x)), y: Math.min(0, Math.max(FH - nat.h * scale, y)) };
  };
  // Centre the picture when it first appears.
  useEffect(() => { if (nat) setPos({ x: (FW - nat.w * base) / 2, y: (FH - nat.h * base) / 2 }); }, [nat]); // eslint-disable-line react-hooks/exhaustive-deps
  // Keep the same centre when zooming.
  function changeZoom(z: number) {
    if (!nat) return;
    const cx = (FW / 2 - pos.x) / scale;
    const cy = (FH / 2 - pos.y) / scale;
    const ns = base * z;
    const nx = Math.min(0, Math.max(FW - nat.w * ns, FW / 2 - cx * ns));
    const ny = Math.min(0, Math.max(FH - nat.h * ns, FH / 2 - cy * ns));
    setZoom(z);
    setPos({ x: nx, y: ny });
  }

  function down(e: PointerEvent<HTMLDivElement>) {
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.current.size === 2) { pinch.current = { d: gap() || 1, z: zoom }; drag.current = null; return; }
    drag.current = { px: e.clientX, py: e.clientY, ox: pos.x, oy: pos.y };
  }
  function move(e: PointerEvent<HTMLDivElement>) {
    if (pointers.current.has(e.pointerId)) pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pinch.current && pointers.current.size >= 2) { changeZoom(Math.min(4, Math.max(1, (pinch.current.z * gap()) / pinch.current.d))); return; }
    const d = drag.current;
    if (d) setPos(clamp(d.ox + e.clientX - d.px, d.oy + e.clientY - d.py));
  }
  function up(e: PointerEvent<HTMLDivElement>) {
    pointers.current.delete(e.pointerId);
    pinch.current = null;
    const rest = [...pointers.current.values()][0];
    drag.current = rest ? { px: rest.x, py: rest.y, ox: pos.x, oy: pos.y } : null;
  }
  function wheel(e: WheelEvent<HTMLDivElement>) { changeZoom(Math.min(4, Math.max(1, zoom - e.deltaY * 0.003))); }

  async function use() {
    if (!nat) return;
    setBusy(true);
    try {
      const bmp = await createImageBitmap(file);
      const canvas = document.createElement('canvas');
      canvas.width = outWidth;
      canvas.height = Math.round(outWidth / aspect);
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('This browser cannot resize pictures.');
      ctx.drawImage(bmp, -pos.x / scale, -pos.y / scale, FW / scale, FH / scale, 0, 0, canvas.width, canvas.height);
      const blob: Blob = await new Promise((res, rej) => canvas.toBlob((b) => (b ? res(b) : rej(new Error('Could not read that picture.'))), 'image/jpeg', 0.86));
      onDone(new File([blob], 'picture.jpg', { type: 'image/jpeg' }));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not use that picture.');
      setBusy(false);
    }
  }

  return createPortal(
    <div className="ifit" role="dialog" aria-modal="true" aria-label={title}>
      <div className="ifit__card">
        <h2>{title}</h2>
        <p className="ifit__hint">Drag to move the picture. Pinch with two fingers to zoom.</p>
        <div className={`ifit__frame${shape === 'circle' ? ' ifit__frame--circle' : ''}`} style={{ width: FW, height: FH }} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onWheel={wheel}>
          {url && nat && <img src={url} alt="" draggable={false} style={{ width: nat.w * scale, height: nat.h * scale, transform: `translate(${pos.x}px, ${pos.y}px)` }} />}
          <span className="ifit__grid" aria-hidden="true" />
          {shape === 'circle' && <span className="ifit__ring" aria-hidden="true" />}
        </div>
        <div className="ifit__zoom" role="group" aria-label="Zoom">
          <button type="button" className="ifit__step" aria-label="Zoom out" onClick={() => changeZoom(Math.max(1, zoom - 0.25))}>−</button>
          <button type="button" className="ifit__step" aria-label="Zoom in" onClick={() => changeZoom(Math.min(4, zoom + 0.25))}>+</button>
        </div>
        {error && <p className="form-error" role="alert">{error}</p>}
        <div className="ifit__row">
          <button type="button" className="ifit__btn" onClick={onCancel} disabled={busy}>Cancel</button>
          <button type="button" className="ifit__btn ifit__btn--main" onClick={() => void use()} disabled={busy || !nat}>{busy ? 'Working…' : 'Use picture'}</button>
        </div>
      </div>
    </div>,
    document.body,
  );
}

/** Tap a profile picture to see it full size. */
export function PhotoViewer({ src, name, onClose }: { src: string; name: string; onClose: () => void }) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [onClose]);
  return createPortal(
    <div className="ifit ifit--photo" role="dialog" aria-modal="true" aria-label={`${name}'s picture`} onClick={onClose}>
      <img src={src} alt={`${name}'s profile picture`} />
      <button type="button" className="ifit__x" aria-label="Close" onClick={onClose}>×</button>
    </div>,
    document.body,
  );
}
