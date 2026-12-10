/**
 * Page X, the surprise half-price market. Every rule (the meter, daily caps, who may see it, half price rounded down, one
 * purchase per full meter) is enforced by supabase/044_page_x.sql. This file only asks the database to act.
 */
import { supabase } from '../../services/database';

function client() {
  if (!supabase) throw new Error('The database is not connected yet.');
  return supabase;
}

type Row = Record<string, unknown>;
const str = (v: unknown) => (typeof v === 'string' ? v : '');
const num = (v: unknown) => Number(v) || 0;

const SHOWABLE = [
  'Sign in first',
  'Your account is suspended',
  'Page X is not open for you right now',
  'That reward is not in Page X',
  'That reward is sold out',
  'You have reached the limit for this reward',
  'Not enough Crumb Points',
  'Add your WhatsApp number first',
  'Delivery is not available',
  'This item is not ready yet',
  'Owner only',
  'Choose a number from',
  'No such account',
];

function failure(message: string): Error {
  console.error('[page-x]', message);
  if (/could not find the function|schema cache/i.test(message)) return new Error('The app and the database are out of step. Deploy the newest app update and run every SQL file in order up to 044, then try again.');
  const hit = SHOWABLE.find((text) => message.includes(text));
  return new Error(hit ? message : 'Something went wrong. Please try again.');
}

async function call(name: string, args?: Record<string, unknown>): Promise<unknown> {
  const { data, error } = await client().rpc(name, args);
  if (error) throw failure(error.message);
  return data;
}

/* ------------------------------ Filling the meter ------------------------------ */

export type PageXActivity = 'login' | 'event' | 'game' | 'reward_view' | 'reward_buy' | 'time';

const lastSent = new Map<string, number>();

/**
 * Tell the database something happened. Fire and forget: it never throws and never shows anything. The database decides what
 * it is worth. The same kind is sent at most once every few seconds, to keep the traffic small.
 */
export function trackPageX(kind: PageXActivity): void {
  if (!supabase) return;
  const now = Date.now();
  if (now - (lastSent.get(kind) ?? 0) < 4000) return;
  lastSent.set(kind, now);
  void Promise.resolve(supabase.rpc('page_x_track', { p_kind: kind })).catch(() => undefined);
}

/** True when the icon should appear now. Asking counts as being shown, so a refresh cannot show it twice. */
export async function pageXAppear(): Promise<boolean> {
  try {
    return (await call('page_x_appear')) === true;
  } catch {
    return false;
  }
}

/* ---------------------------------- Market ---------------------------------- */

export interface MarketItem {
  id: string;
  name: string;
  description: string;
  image: string | null;
  kind: 'physical' | 'digital';
  regularPrice: number;
  price: number;
  left: number | null;
}

function toItem(r: Row): MarketItem {
  return {
    id: str(r.id),
    name: str(r.name),
    description: str(r.description),
    image: str(r.image_path) || null,
    kind: r.kind === 'digital' ? 'digital' : 'physical',
    regularPrice: num(r.regular_price),
    price: num(r.price),
    left: r.stock === null || r.stock === undefined ? null : num(r.stock),
  };
}

export async function getMarket(): Promise<MarketItem[]> {
  return ((await call('page_x_market')) as Row[] | null ?? []).map(toItem);
}

export type BuyResult = { kind: 'item' } | { kind: 'digital'; title: string; url: string };

export async function buyFromMarket(reward: string, place: string | null): Promise<BuyResult> {
  const r = (await call('page_x_buy', { p_reward: reward, p_location: place })) as Row;
  return r.kind === 'digital' ? { kind: 'digital', title: str(r.title), url: str(r.url) } : { kind: 'item' };
}

/* ----------------------------------- Owner ----------------------------------- */

export interface PageXRule {
  kind: PageXActivity;
  points: number;
  dailyMax: number;
}
export interface PageXSettings {
  enabled: boolean;
  target: number;
  returnHours: number;
  rules: PageXRule[];
}

export async function ownerGetPageX(): Promise<PageXSettings> {
  const r = (await call('owner_get_page_x')) as { settings: Row; rules: Row[] };
  return {
    enabled: r.settings.enabled === true,
    target: num(r.settings.meter_target),
    returnHours: num(r.settings.return_hours),
    rules: (r.rules ?? []).map((x) => ({ kind: str(x.kind) as PageXActivity, points: num(x.points), dailyMax: num(x.daily_max) })),
  };
}

export async function ownerSetPageX(s: PageXSettings): Promise<void> {
  await call('owner_set_page_x', {
    p_enabled: s.enabled,
    p_target: s.target,
    p_return_hours: s.returnHours,
    p_rules: s.rules.map((x) => ({ kind: x.kind, points: x.points, daily_max: x.dailyMax })),
  });
}

export interface PageXAccount {
  userId: string;
  username: string;
  points: number;
  target: number;
  isNew: boolean;
}

export async function ownerFindAccount(username: string): Promise<PageXAccount | null> {
  const rows = ((await call('owner_page_x_find', { p_username: username })) as Row[] | null) ?? [];
  const r = rows[0];
  return r ? { userId: str(r.user_id), username: str(r.username), points: num(r.points), target: num(r.target), isNew: r.is_new === true } : null;
}

export async function ownerSetMeter(userId: string, points: number): Promise<void> {
  await call('owner_page_x_set_meter', { p_user: userId, p_points: points });
}

export async function ownerPreview(): Promise<MarketItem[]> {
  return (((await call('owner_page_x_preview')) as Row[] | null) ?? []).map(toItem);
}

export interface PageXAnalytics {
  metersStarted: number;
  metersFull: number;
  shown: number;
  opened: number;
  bought: number;
  pointsSpent: number;
  offered: number;
  topRewards: { name: string; count: number }[];
}

export async function ownerAnalytics(days: number): Promise<PageXAnalytics> {
  const r = (await call('owner_page_x_analytics', { p_days: days })) as Row;
  return {
    metersStarted: num(r.meters_started),
    metersFull: num(r.meters_full),
    shown: num(r.shown),
    opened: num(r.opened),
    bought: num(r.bought),
    pointsSpent: num(r.points_spent),
    offered: num(r.offered),
    topRewards: ((r.top_rewards as Row[] | null) ?? []).map((x) => ({ name: str(x.name), count: num(x.count) })),
  };
}

/** Owner: puts a reward in (or takes it out of) Page X. */
export async function ownerSetRewardPageX(id: string, inPageX: boolean): Promise<void> {
  if (!supabase) throw new Error('The database is not connected.');
  const { error } = await supabase.from('rewards').update({ page_x: inPageX }).eq('id', id);
  if (error) throw new Error(error.message);
}
