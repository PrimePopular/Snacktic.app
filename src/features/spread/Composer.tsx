import { useEffect, useRef, useState } from 'react';
import type { ChangeEvent } from 'react';
import { createPortal } from 'react-dom';
import { createSpreadPost } from './spreadService';
import { SnackticAvatar } from './PostCard';
import type { SpreadPost } from './spreadService';

const MAX = 500;

/** Full-screen composer, like X: close on the left, Post on the right, your avatar and a big empty box, tools along the bottom. */
export function Composer({ userId, name, avatarUrl, canPostAsSnacktic, replyTo, onClose, onPosted }: {
  userId: string; name: string; avatarUrl: string | null; canPostAsSnacktic: boolean; replyTo?: SpreadPost | null; onClose: () => void; onPosted: () => void;
}) {
  const [text, setText] = useState('');
  const [files, setFiles] = useState<File[]>([]);
  // Students can add up to 4 pictures; the Snacktic team can add up to 10 for a swipeable album.
  const [asSnacktic, setAsSnacktic] = useState(false);
  const maxPics = asSnacktic ? 10 : 4;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [height, setHeight] = useState<number | null>(null);
  const box = useRef<HTMLTextAreaElement>(null);
  const pick = useRef<HTMLInputElement>(null);

  // Keep the toolbar above the keyboard on phones.
  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return undefined;
    const fit = () => setHeight(vv.height);
    fit();
    vv.addEventListener('resize', fit);
    return () => vv.removeEventListener('resize', fit);
  }, []);
  useEffect(() => {
    box.current?.focus();
    const old = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = old; };
  }, []);

  const urls = files.map((f) => URL.createObjectURL(f));
  useEffect(() => () => urls.forEach((u) => URL.revokeObjectURL(u)));

  function add(e: ChangeEvent<HTMLInputElement>) {
    setFiles([...files, ...Array.from(e.target.files ?? [])].slice(0, maxPics));
    e.target.value = '';
  }
  const empty = text.trim() === '' && files.length === 0;
  async function post() {
    if (busy || empty) return;
    setBusy(true);
    setError('');
    try {
      await createSpreadPost(userId, text, files, asSnacktic, replyTo ? replyTo.id : null);
      onPosted();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not post.');
      setBusy(false);
    }
  }
  const used = text.length / MAX;
  const ring = 2 * Math.PI * 10;

  return createPortal(
    <div className="sp-sheet" role="dialog" aria-modal="true" aria-label="New post" style={height ? { height } : undefined}>
      <div className="sp-sheet__top">
        <button type="button" className="sp-sheet__x" aria-label="Close" onClick={() => { if (empty || window.confirm('Throw this post away?')) onClose(); }}>
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.200" strokeLinecap="round" aria-hidden="true"><path d="M5 5l14 14M19 5 5 19" /></svg>
        </button>
        <strong className="sp-sheet__title">{replyTo ? 'Respond' : 'New post'}</strong>
        <span className="sp-sheet__gap" aria-hidden="true" />
      </div>
      <div className="sp-sheet__body">
        {asSnacktic ? <SnackticAvatar size={44} /> : (
          <span className="sp-avatar" aria-hidden="true">{avatarUrl ? <img src={avatarUrl} alt="" /> : name.charAt(0).toUpperCase()}</span>
        )}
        <div className="sp-sheet__col">
          <div className="sp-sheet__name"><strong>{asSnacktic ? 'Snacktic' : name}</strong></div>
          <textarea ref={box} value={text} maxLength={MAX} placeholder={replyTo ? 'Share your thoughts…' : asSnacktic ? 'Post as Snacktic' : "What's new?"} aria-label="Write a post" onChange={(e) => setText(e.target.value)} />
          {files.length > 0 && (
            <ul className="sp-thumbs sp-thumbs--big"><li className="sp-shape-note">Any shape works. Your picture shows in its own shape.</li>
              {files.map((f, i) => (
                <li key={`${f.name}${i}`}>
                  <img src={urls[i]} alt="Picture to post" />
                  <button type="button" aria-label="Remove picture" onClick={() => setFiles(files.filter((_, j) => j !== i))}>×</button>
                </li>
              ))}
            </ul>
          )}
          {replyTo && (
            <div className="sp-quote" role="note" aria-label="The post you are answering">
              <div className="sp-quote__who">Responding to <strong>{replyTo.official ? 'Snacktic' : replyTo.username}</strong></div>
              {replyTo.body && <p>{replyTo.body}</p>}
            </div>
          )}
          {error && <p className="form-error" role="alert">{error}</p>}
        </div>
      </div>
      {canPostAsSnacktic && (
        <div className="sp-sheet__as" role="group" aria-label="Post as">
          <span>Posting as</span>
          <button type="button" aria-pressed={!asSnacktic} onClick={() => setAsSnacktic(false)}>You</button>
          <button type="button" aria-pressed={asSnacktic} onClick={() => setAsSnacktic(true)}>Snacktic</button>
        </div>
      )}
      <div className="sp-sheet__tools">
        <button type="button" className="sp-tool" aria-label="Add a picture" disabled={files.length >= maxPics} onClick={() => pick.current?.click()}>
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="3" /><circle cx="9" cy="10" r="1.800" /><path d="m21 16-5-5-9 9" /></svg>
        </button>
        <input ref={pick} type="file" accept="image/*" multiple hidden onChange={add} />
        <span className="sp-sheet__meter" aria-label={`${MAX - text.length} characters left`}>
          {MAX - text.length <= 60 && <b className={MAX - text.length <= 10 ? 'is-low' : ''}>{MAX - text.length}</b>}
          <svg width="26" height="26" viewBox="0 0 26 26" aria-hidden="true"><circle cx="13" cy="13" r="10" fill="none" stroke="var(--border)" strokeWidth="2.500" /><circle cx="13" cy="13" r="10" fill="none" stroke={MAX - text.length <= 10 ? 'var(--color-rose)' : 'var(--color-orange)'} strokeWidth="2.500" strokeLinecap="round" strokeDasharray={ring} strokeDashoffset={ring * (1 - used)} transform="rotate(-90 13 13)" /></svg>
        </span>
        <button type="button" className="sp-sheet__post" disabled={busy || empty} onClick={() => void post()}>{busy ? 'Posting…' : 'Post'}</button>
      </div>
    </div>,
    document.body,
  );
}
