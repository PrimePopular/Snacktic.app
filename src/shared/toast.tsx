import { useEffect, useState } from 'react';

type Kind = 'work' | 'ok' | 'bad';
interface Item { id: number; text: string; kind: Kind }
const EVT = 'snacktic:toast';
let next = 1;

/** Tells the person that what they pressed is happening ("Working…"), done, or failed. One at a time, bottom of the screen. */
export function toast(text: string, kind: Kind = 'ok'): number {
  const id = next++;
  window.dispatchEvent(new CustomEvent<Item>(EVT, { detail: { id, text, kind } }));
  return id;
}
/** Wraps a task: "Working…" while it runs, then the done text, or the error. Returns the task's result. */
export async function withToast<T>(task: () => Promise<T>, done: string, working = 'Working…'): Promise<T> {
  toast(working, 'work');
  try { const r = await task(); toast(done, 'ok'); return r; } catch (e) { toast(e instanceof Error ? e.message : 'Something went wrong.', 'bad'); throw e; }
}

export function ToastHost() {
  const [item, setItem] = useState<Item | null>(null);
  useEffect(() => {
    let timer = 0;
    const on = (e: Event) => {
      const it = (e as CustomEvent<Item>).detail;
      setItem(it);
      window.clearTimeout(timer);
      if (it.kind !== 'work') timer = window.setTimeout(() => setItem((cur) => (cur && cur.id === it.id ? null : cur)), it.kind === 'bad' ? 5000 : 2200);
      else timer = window.setTimeout(() => setItem((cur) => (cur && cur.id === it.id ? null : cur)), 20000);
    };
    window.addEventListener(EVT, on);
    return () => { window.removeEventListener(EVT, on); window.clearTimeout(timer); };
  }, []);
  if (!item) return null;
  return <div className={`toast toast--${item.kind}`} role="status" aria-live="polite">{item.kind === 'work' && <span className="toast__spin" aria-hidden="true" />}{item.text}</div>;
}
