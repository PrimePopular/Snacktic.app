import { supabase } from '../../services/database';

/**
 * Behaviour summary. Counts only, kept on the phone and sent once for each FINISHED day: seconds per section, how many things
 * of each kind were opened, games played, interest tags and notification taps. Never typed text, messages or anything personal.
 */
interface DayData {
  sections: Record<string, number>;
  opened: Record<string, number>;
  games: Record<string, number>;
  interests: Record<string, number>;
  notifTaps: number;
}
interface Store { uid: string; days: Record<string, DayData> }

const KEY = 'snacktic.behaviour';
let currentUid: string | null = null;

const localDay = (d = new Date()) => d.toLocaleDateString('en-CA'); // YYYY-MM-DD in the phone's own time zone
const empty = (): DayData => ({ sections: {}, opened: {}, games: {}, interests: {}, notifTaps: 0 });

function read(): Store | null {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Store | null;
    return raw && typeof raw.uid === 'string' && raw.days ? raw : null;
  } catch { return null; }
}
function write(s: Store) {
  try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* storage full or blocked: skip */ }
}
function bump(map: Record<string, number>, key: string, by: number) {
  const k = key.slice(0, 40);
  map[k] = (map[k] ?? 0) + by;
}
function update(fn: (d: DayData) => void) {
  if (!currentUid) return;
  let s = read();
  if (!s || s.uid !== currentUid) s = { uid: currentUid, days: {} };
  const day = localDay();
  const d = (s.days[day] = s.days[day] ?? empty());
  fn(d);
  write(s);
}

export function noteOpen(kind: string) { update((d) => bump(d.opened, kind, 1)); }
export function noteGame(id: string) { update((d) => bump(d.games, id, 1)); }
export function noteInterest(tag: string) { update((d) => bump(d.interests, tag, 1)); }
export function noteNotificationTap() { update((d) => { d.notifTaps += 1; }); }

function sectionOf(): string {
  const path = (window.location.hash.replace(/^#/, '').split('?')[0] || '/').split('/').filter(Boolean)[0];
  return path || 'home';
}

/** Send every finished day that is still waiting, then forget it. A day the server already has is simply dropped. */
async function flush() {
  if (!supabase || !currentUid) return;
  const s = read();
  if (!s || s.uid !== currentUid) return;
  const now = localDay();
  for (const day of Object.keys(s.days).sort()) {
    if (day >= now) continue;
    const { error } = await supabase.rpc('submit_behaviour', { p_day: day, p_summary: s.days[day] });
    if (!error) delete s.days[day];
    else break; // try again next time
  }
  // Anything older than 9 days can no longer be accepted, so drop it.
  const cutoff = localDay(new Date(Date.now() - 9 * 86400000));
  for (const day of Object.keys(s.days)) if (day < cutoff) delete s.days[day];
  write(s);
}

let timer: number | undefined;
let listening = false;

/** Start counting for this signed-in person. Pass null on sign-out. */
export function startBehaviour(uid: string | null) {
  currentUid = uid;
  if (timer !== undefined) { window.clearInterval(timer); timer = undefined; }
  if (!uid) return;

  // Someone opened the app from a notification.
  try {
    const url = new URL(window.location.href);
    if (url.searchParams.get('from') === 'push') {
      noteNotificationTap();
      url.searchParams.delete('from');
      window.history.replaceState(null, '', url.pathname + (url.search ? url.search : '') + url.hash);
    }
  } catch { /* ignore */ }
  if (!listening && 'serviceWorker' in navigator) {
    listening = true;
    navigator.serviceWorker.addEventListener('message', (e: MessageEvent) => {
      if ((e.data as { type?: string } | null)?.type === 'snacktic-notif-tap') noteNotificationTap();
    });
  }

  void flush();
  let lastDay = localDay();
  timer = window.setInterval(() => {
    if (document.visibilityState !== 'visible') return;
    update((d) => bump(d.sections, sectionOf(), 5));
    if (localDay() !== lastDay) { lastDay = localDay(); void flush(); }
  }, 5000);
}

