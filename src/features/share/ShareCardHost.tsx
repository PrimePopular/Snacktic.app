import { useEffect, useId, useState, useSyncExternalStore } from 'react';
import { Button, Modal } from '../../shared/components';
import { getShareCardPreview, showShareCardPreview, subscribeShareCardPreview } from './shareCardStore';

/** Mounted once. Shows the picture card when the device cannot send it straight to another app. */
export function ShareCardHost() {
  const p = useSyncExternalStore(subscribeShareCardPreview, getShareCardPreview);
  const [url, setUrl] = useState('');
  const [note, setNote] = useState('');
  const id = useId();
  useEffect(() => {
    if (!p) { setUrl(''); return undefined; }
    const u = URL.createObjectURL(p.blob);
    setUrl(u); setNote('');
    return () => URL.revokeObjectURL(u);
  }, [p]);
  async function copy() {
    if (!p) return;
    try { await navigator.clipboard.writeText(`${p.text}\n${p.link}`); setNote('Link copied. Paste it with the picture.'); } catch { setNote('Could not copy. Press and hold the link to copy it.'); }
  }
  return (
    <Modal open={p !== null} onClose={() => showShareCardPreview(null)} labelledBy={id}>
      {p && (
        <div className="share-sheet">
          <h2 id={id}>Share this card</h2>
          {url && <img className="share-card__img" src={url} alt={`Picture card: ${p.title}`} />}
          <div className="share-sheet__actions">
            <a className="btn btn--primary" href={url} download="snacktic.jpg">Download picture</a>
            <Button variant="secondary" onClick={() => void copy()}>Copy link</Button>
          </div>
          {note && <p className="text-small" role="status">{note}</p>}
          <Button variant="ghost" onClick={() => showShareCardPreview(null)}>Close</Button>
        </div>
      )}
    </Modal>
  );
}
