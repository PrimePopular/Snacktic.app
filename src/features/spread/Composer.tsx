import { useEffect, useRef, useState } from 'react';
import type { ChangeEvent } from 'react';
import { createPortal } from 'react-dom';
import { toast } from '../../shared/toast';
import { canSchedule, cancelScheduled, createSpreadPost, myScheduled, schedulePost } from './spreadService';
import type { ScheduledPost } from './spreadService';
import { SnackticAvatar } from './PostCard';
import type { SpreadPost } from './spreadService';
import { listStyleItems } from '../styleshop/styleService';
import { COLORS, FRAMES, headerFor, plainText, pollBlock, RichBody } from './richText';
import type { Align } from './richText';

const MAX = 500;
const pad = (n: number) => String(n).padStart(2, '0');
const inputValue = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
const atNine = (days: number) => { const d = new Date(); d.setDate(d.getDate() + days); d.setHours(9, 0, 0, 0); return d; };
const whenText = (iso: string) => new Date(iso).toLocaleString(undefined, { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });

/** Full-screen composer, like X: close on the left, Post on the right, your avatar and a big empty box, tools along the bottom. */
export function Composer({ userId, name, avatarUrl, canPostAsSnacktic, replyTo, onClose, onPosted }: {
  userId: string; name: string; avatarUrl: string | null; canPostAsSnacktic: boolean; replyTo?: SpreadPost | null; onClose: () => void; onPosted: () => void;
}) {
  const [text, setText] = useState('');
  const [files, setFiles] = useState<File[]>([]);
  // Students can add up to 4 pictures; the Snacktic team can add up to 10 for a swipeable album.
  const [asSnacktic, setAsSnacktic] = useState(false);
  const [pollOn, setPollOn] = useState(false);
  const [ownedFrames, setOwnedFrames] = useState<string[]>([]);
  useEffect(() => { void listStyleItems().then((l) => setOwnedFrames(l.filter((i) => i.kind === 'postframe' && i.owned).map((i) => i.slug))); }, []);
  const [opts, setOpts] = useState(['', '']);
  const maxPics = asSnacktic ? 10 : 4;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [height, setHeight] = useState<number | null>(null);
  const [top, setTop] = useState(0);
  const [align, setAlign] = useState<Align>('l');
  const [frame, setFrame] = useState<string | null>(null);
  const [sel, setSel] = useState<[number, number]>([0, 0]);
  const [canSched, setCanSched] = useState(false);
  const [schedOn, setSchedOn] = useState(false);
  const [when, setWhen] = useState(() => inputValue(atNine(1)));
  const [waiting, setWaiting] = useState<ScheduledPost[]>([]);
  const box = useRef<HTMLTextAreaElement>(null);
  const pick = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (replyTo) return;
    void canSchedule().then((ok) => { setCanSched(ok); if (ok) void myScheduled().then(setWaiting); }).catch(() => undefined);
  }, [replyTo]);

  // Keep the toolbar above the keyboard on phones.
  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return undefined;
    const fit = () => { setHeight(vv.height); setTop(vv.offsetTop); };
    fit();
    vv.addEventListener('resize', fit);
    vv.addEventListener('scroll', fit);
    return () => { vv.removeEventListener('resize', fit); vv.removeEventListener('scroll', fit); };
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
  const pollOpts = pollOn && !replyTo ? opts.map((o) => o.trim()).filter(Boolean) : [];
  const pollText = pollOpts.length >= 2 ? pollBlock(pollOpts) : '';
  const empty = text.trim() === '' && files.length === 0;
  const head = headerFor(align, files.length === 0 && !replyTo ? frame : null);
  const built = head + text + pollText;
  const limit = MAX - head.length - pollText.length;
  function wrapSel(open: string, close: string) {
    const [a, b] = sel;
    if (a === b) { toast('Select some words first, then tap this.', 'bad'); return; }
    const next = `${text.slice(0, a)}${open}${text.slice(a, b)}${close}${text.slice(b)}`;
    if (head.length + next.length + pollText.length > MAX) { toast('That is over the limit.', 'bad'); return; }
    setText(next);
    window.setTimeout(() => { box.current?.focus(); box.current?.setSelectionRange(b + open.length + close.length, b + open.length + close.length); }, 0);
  }
  async function post() {
    if (busy || empty) return;
    if (pollOn && !replyTo && pollOpts.length < 2) { setError('A poll needs at least 2 options.'); return; }
    setBusy(true);
    setError('');
    try {
      if (schedOn) {
        const at = new Date(when);
        if (Number.isNaN(at.getTime())) throw new Error('Pick a date and time first.');
        await schedulePost(userId, built, files, asSnacktic, at);
        toast(`Scheduled for ${whenText(at.toISOString())}`, 'ok');
        setText(''); setFiles([]); setPollOn(false); setOpts(['', '']); setBusy(false);
        setWaiting(await myScheduled());
        return;
      }
      await createSpreadPost(userId, built, files, asSnacktic, replyTo ? replyTo.id : null);
      onPosted();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not post.');
      setBusy(false);
    }
  }
  const used = built.length / MAX;
  const ring = 2 * Math.PI * 10;

  return createPortal(
    <div className="sp-sheet" role="dialog" aria-modal="true" aria-label="New post" style={height ? { height, top, bottom: 'auto' } : undefined}>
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
          <textarea ref={box} value={text} maxLength={limit} style={{ textAlign: align === 'c' ? 'center' : align === 'r' ? 'right' : 'left' }} onSelect={(e) => setSel([e.currentTarget.selectionStart, e.currentTarget.selectionEnd])} placeholder={replyTo ? 'Share your thoughts…' : asSnacktic ? 'Post as Snacktic' : "What's new?"} aria-label="Write a post" onChange={(e) => setText(e.target.value)} />
          <div className="sp-fmt" role="group" aria-label="Style your text">
            <button type="button" aria-label="Bold" onClick={() => wrapSel('**', '**')}><b>B</b></button>
            {COLORS.map((c, i) => <button key={c} type="button" className="sp-dot" aria-label={`Colour ${i + 1}`} onClick={() => wrapSel(`[[${i + 1}:`, ']]')}><i style={{ background: c }} /></button>)}
            <span className="sp-fmt__sep" aria-hidden="true" />
            {(['l', 'c', 'r'] as const).map((a) => (
              <button key={a} type="button" aria-label={a === 'l' ? 'Align left' : a === 'c' ? 'Align centre' : 'Align right'} aria-pressed={align === a} onClick={() => setAlign(a)}>
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
                  {a === 'l' && <path d="M4 6h16M4 12h10M4 18h14" />}{a === 'c' && <path d="M4 6h16M7 12h10M5 18h14" />}{a === 'r' && <path d="M4 6h16M10 12h10M6 18h14" />}
                </svg>
              </button>
            ))}
          </div>
          {files.length === 0 && !replyTo && (
            <div className="sp-frames" role="group" aria-label="Colour background for a text post">
              <button type="button" aria-pressed={frame === null} style={{ background: 'var(--bg-sunken)', color: 'var(--text-primary)' }} onClick={() => setFrame(null)}>No colour</button>
              {FRAMES.filter((f) => !f.shop || ownedFrames.includes(f.shop) || asSnacktic).map((f) => <button key={f.id} type="button" aria-pressed={frame === f.id} style={{ background: f.bg, color: f.fg }} onClick={() => setFrame(f.id)}>{f.name}</button>)}
              {!asSnacktic && FRAMES.some((f) => f.shop && !ownedFrames.includes(f.shop)) && <button type="button" style={{ background: 'var(--bg-sunken)', color: 'var(--text-primary)' }} onClick={() => toast('More colours are in Rewards, under Style, Post colours.', 'ok')}>🔒 More</button>}
            </div>
          )}
          {(frame || built.includes('**') || built.includes('[[') || align !== 'l') && (
            <div className="sp-preview"><span className="sp-hint">How it will look</span><RichBody body={built} hasPictures={files.length > 0} /></div>
          )}
          <p className="sp-hint">Pictures: {files.length} of {maxPics}. Want to share a video? Paste a YouTube link in your post.{files.length === 1 ? ' With one picture you can also use the align buttons to place it left, centre or right.' : ''}</p>
          {pollOn && !replyTo && (
            <div className="sp-pollform" role="group" aria-label="Poll options">
              <strong>Poll options</strong>
              {opts.map((o, i) => (
                <div key={i} className="sp-pollform__row">
                  <input value={o} maxLength={40} placeholder={`Option ${i + 1}`} aria-label={`Option ${i + 1}`} onChange={(e) => setOpts(opts.map((x, j) => (j === i ? e.target.value.replace(/\n/g, ' ') : x)))} />
                  {opts.length > 2 && <button type="button" aria-label={`Remove option ${i + 1}`} onClick={() => setOpts(opts.filter((_, j) => j !== i))}>×</button>}
                </div>
              ))}
              {opts.length < 4 && <button type="button" className="sp-pollform__add" onClick={() => setOpts([...opts, ''])}>+ Add an option</button>}
              <p className="sp-hint">People vote once and cannot change it. Nobody sees who voted for what.</p>
            </div>
          )}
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
              {replyTo.body && <p>{plainText(replyTo.body)}</p>}
            </div>
          )}
          {error && <p className="form-error" role="alert">{error}</p>}
          {schedOn && (
            <div className="sp-sched">
              <label htmlFor="sp-when">Send it on</label>
              <input id="sp-when" type="datetime-local" value={when} onChange={(e) => setWhen(e.target.value)} />
              <div className="sp-sched__quick">
                <button type="button" onClick={() => setWhen(inputValue(atNine(1)))}>Tomorrow 9:00</button>
                <button type="button" onClick={() => setWhen(inputValue(atNine(2)))}>In 2 days</button>
                <button type="button" onClick={() => setWhen(inputValue(atNine(7)))}>Next week</button>
              </div>
              <p className="sp-sched__note">Post, then change the date and post again. Each one goes out by itself, as {asSnacktic ? 'Snacktic' : 'you'}.</p>
              {waiting.length > 0 && (
                <>
                  <strong>Waiting ({waiting.length})</strong>
                  <ul className="sp-sched__list">
                    {waiting.map((w) => (
                      <li key={w.id}>
                        <span><b>{whenText(w.at)}</b>{w.asSnacktic ? ' · Snacktic' : ''}{w.mine ? '' : ` · ${w.by}`}<i>{w.body || `${w.images.length} picture${w.images.length === 1 ? '' : 's'}`}</i></span>
                        <button type="button" onClick={() => void cancelScheduled(w.id).then(() => myScheduled()).then(setWaiting).catch(() => toast('Could not cancel.', 'bad'))}>Cancel</button>
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </div>
          )}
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
        {!replyTo && (
          <button type="button" className="sp-tool" aria-label="Add a poll" aria-pressed={pollOn} onClick={() => setPollOn(!pollOn)}>
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 20V10M12 20V4M19 20v-7" /></svg>
          </button>
        )}
        {canSched && !replyTo && (
          <button type="button" className="sp-tool" aria-label="Schedule for later" aria-pressed={schedOn} onClick={() => setSchedOn(!schedOn)}>
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></svg>
          </button>
        )}
        <span className="sp-sheet__meter" aria-label={`${MAX - built.length} characters left`}>
          {MAX - built.length <= 60 && <b className={MAX - built.length <= 10 ? 'is-low' : ''}>{MAX - built.length}</b>}
          <svg width="26" height="26" viewBox="0 0 26 26" aria-hidden="true"><circle cx="13" cy="13" r="10" fill="none" stroke="var(--border)" strokeWidth="2.500" /><circle cx="13" cy="13" r="10" fill="none" stroke={MAX - built.length <= 10 ? 'var(--color-rose)' : 'var(--color-orange)'} strokeWidth="2.500" strokeLinecap="round" strokeDasharray={ring} strokeDashoffset={ring * (1 - used)} transform="rotate(-90 13 13)" /></svg>
        </span>
        <button type="button" className="sp-sheet__post" disabled={busy || empty} onClick={() => void post()}>{busy ? (schedOn ? 'Scheduling…' : 'Posting…') : schedOn ? 'Schedule' : 'Post'}</button>
      </div>
    </div>,
    document.body,
  );
}
