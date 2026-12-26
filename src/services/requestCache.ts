/**
 * Shared requests for the database. Plugged into the Supabase client (see database.ts).
 *
 * Why: one screen used to ask the same question two or three times at once, and every request costs the student about a
 * quarter of a second plus data. Now:
 *   1. Identical reads that are in flight at the same moment share one answer.
 *   2. Things that rarely change (settings, categories, the rewards list...) are remembered for a short time.
 *   3. Any change a student or admin makes (a post, a claim, an edit) forgets everything remembered, so nothing looks stale.
 * Everything is kept per signed-in person (the key includes their token) and only in memory, never on disk.
 */

const SECOND = 1000;

/** How long a read of this table is remembered. Tables not listed are only shared while in flight. */
const TABLE_TTL: Record<string, number> = {
  reward_settings: 120 * SECOND,
  app_settings: 30 * SECOND,
  campaigns: 120 * SECOND,
  event_categories: 300 * SECOND,
  reward_categories: 300 * SECOND,
  delivery_locations: 300 * SECOND,
  news_items: 120 * SECOND,
  billboard_posts: 60 * SECOND,
  events: 60 * SECOND,
  places: 120 * SECOND,
  rewards: 60 * SECOND,
  ads: 60 * SECOND,
  announcements: 60 * SECOND,
  shops: 120 * SECOND,
  shop_products: 120 * SECOND,
  gallery_games: 120 * SECOND,
  game_art: 300 * SECOND,
};

/** Functions that only read: shared, and remembered for a short time. */
const READ_RPC_TTL: Record<string, number> = {
  get_my_balance: 0,
  anon_status: 30 * SECOND,
  bonus_status: 20 * SECOND,
  daily_login_status: 30 * SECOND,
  vendor_reward_ids: 120 * SECOND,
  my_special_badges: 120 * SECOND,
  my_badges: 120 * SECOND,
  my_invite: 120 * SECOND,
  my_fp_summary: 60 * SECOND,
  feed_list: 20 * SECOND,
  event_going_info: 20 * SECOND,
  event_going_for: 30 * SECOND,
  feed_snacktic_profile: 60 * SECOND,
  feed_profile: 60 * SECOND,
  behaviour_average: 300 * SECOND,
  my_behaviour_profile: 300 * SECOND,
  // Written once per visit and harmless to repeat: the second call within ten minutes is skipped.
  touch_device: 600 * SECOND,
};

/** Functions that write but must not make the app forget what it remembers (counters and tracking). */
const NEUTRAL_RPC = new Set(['feed_record_views', 'feed_settle', 'page_x_track', 'page_x_appear', 'track_ad_event']);

interface Entry { at: number; ttl: number; done: boolean; p: Promise<Response> }
const memory = new Map<string, Entry>();
const MAX_ENTRIES = 150;

function restPath(url: string): string | null {
  const i = url.indexOf('/rest/v1/');
  return i < 0 ? null : url.slice(i + 9).split('?')[0];
}

function headerValue(init: RequestInit | undefined, name: string): string {
  const h = init?.headers;
  if (!h) return '';
  if (h instanceof Headers) return h.get(name) ?? '';
  if (Array.isArray(h)) return h.find(([k]) => k.toLowerCase() === name)?.[1] ?? '';
  const rec = h as Record<string, string>;
  const k = Object.keys(rec).find((x) => x.toLowerCase() === name);
  return k ? rec[k] : '';
}

function prune(now: number) {
  if (memory.size < MAX_ENTRIES) return;
  for (const [k, e] of memory) if (e.done && now - e.at > e.ttl) memory.delete(k);
  if (memory.size >= MAX_ENTRIES) memory.clear();
}

export function sharedFetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
  const method = (init?.method ?? (typeof input === 'object' && 'method' in input ? input.method : 'GET')).toUpperCase();
  const path = restPath(url);
  if (path === null || init?.signal) return fetch(input, init);

  let ttl: number | null = null; // null = a change: forget everything
  if (method === 'GET' || method === 'HEAD') {
    ttl = TABLE_TTL[path.split('/')[0]] ?? 0;
  } else if (method === 'POST' && path.startsWith('rpc/')) {
    const fn = path.slice(4);
    if (fn in READ_RPC_TTL) ttl = READ_RPC_TTL[fn];
    else if (NEUTRAL_RPC.has(fn)) return fetch(input, init);
  }
  if (ttl === null) {
    memory.clear();
    return fetch(input, init);
  }

  const key = `${method} ${url} ${typeof init?.body === 'string' ? init.body : ''} ${headerValue(init, 'authorization')}`;
  const now = Date.now();
  const hit = memory.get(key);
  if (hit && (!hit.done || now - hit.at < hit.ttl)) return hit.p.then((r) => r.clone());

  prune(now);
  const entry: Entry = { at: now, ttl, done: false, p: fetch(input, init) };
  memory.set(key, entry);
  entry.p.then(
    (r) => {
      entry.done = true;
      entry.at = Date.now();
      if (!r.ok || ttl === 0) memory.delete(key);
    },
    () => { memory.delete(key); },
  );
  return entry.p.then((r) => r.clone());
}
