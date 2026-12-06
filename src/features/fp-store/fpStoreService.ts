/**
 * The Friend Points store. Every rule (open only during a live challenge, visible as soon as saved, stock, one-per-person limit,
 * enough Friend Points, refunds) is enforced by supabase/042_fp_store.sql. This file only asks the database to act.
 */
import { supabase } from '../../services/database';

function client() {
  if (!supabase) throw new Error('The database is not connected yet.');
  return supabase;
}

type Row = Record<string, unknown>;
const str = (v: unknown) => (typeof v === 'string' ? v : '');
const num = (v: unknown) => Number(v) || 0;

/** Database messages that are plain and useful as they are. Anything else becomes a general message. */
const SHOWABLE = [
  'Sign in to buy this',
  'Your account is suspended',
  'The Friend Points store is closed',
  'Add your WhatsApp number first',
  'Delivery is not available',
  'That product is not available',
  'That product is sold out',
  'You already have the most of this product allowed',
  'Not enough Friend Points',
  'Owner only',
  'Admins only',
  'Give the product a name',
  'The price must be',
  'Stock cannot be negative',
  'Product not found',
  'There is nothing new to announce',
  'There is no live challenge',
  'Choose Snacktic or an outside sponsor',
  'The sponsor name must be',
  'Colours must look like',
  'The NEW tag lasts',
  'Purchases per product must be',
  'A link must start with https://',
  'Upload a picture first',
  'You can have at most 6 of these',
  'Slot not found',
  'Order not found',
  'Only pending orders can be changed',
];

function failure(message: string): Error {
  console.error('[fp-store]', message);
  if (/could not find the function|schema cache/i.test(message)) return new Error('The app and the database are out of step. Deploy the newest app update and run every SQL file in order up to 042, then try again.');
  const hit = SHOWABLE.find((text) => message.includes(text));
  return new Error(hit ? message : 'Something went wrong. Please try again.');
}

async function call(name: string, args?: Record<string, unknown>): Promise<unknown> {
  const { data, error } = await client().rpc(name, args);
  if (error) throw failure(error.message);
  return data;
}

export interface StoreProduct {
  id: string;
  name: string;
  description: string;
  image: string | null;
  price: number;
  soldOut: boolean;
  /** Only set when 5 or fewer remain. */
  left: number | null;
  isNew: boolean;
  /** How many the student already has in this challenge. */
  mine: number;
}

export interface StoreSlot {
  id: string;
  slot: 'entrance' | 'top' | 'wide' | 'box' | 'footer';
  image: string;
  link: string | null;
  caption: string;
}

export interface StoreView {
  open: boolean;
  reason?: string;
  campaignName: string;
  endsAt: string;
  balance: number;
  sponsorMode: 'snacktic' | 'outside';
  sponsorName: string;
  primary: string;
  accent: string;
  limitPerProduct: number;
  slots: StoreSlot[];
  products: StoreProduct[];
}

const CLOSED: StoreView = { open: false, campaignName: '', endsAt: '', balance: 0, sponsorMode: 'snacktic', sponsorName: 'Snacktic', primary: '#d6402b', accent: '#ffb703', limitPerProduct: 1, slots: [], products: [] };

export async function getStoreView(): Promise<StoreView> {
  const data = (await call('fp_store_view')) as Row | null;
  if (!data || data.open !== true) return { ...CLOSED, reason: str(data?.reason) };
  const c = (data.campaign ?? {}) as Row;
  const s = (data.settings ?? {}) as Row;
  return {
    open: true,
    campaignName: str(c.name),
    endsAt: str(c.ends_at),
    balance: num(data.balance),
    sponsorMode: s.sponsor_mode === 'outside' ? 'outside' : 'snacktic',
    sponsorName: str(s.sponsor_name) || 'Snacktic',
    primary: str(s.primary) || CLOSED.primary,
    accent: str(s.accent) || CLOSED.accent,
    limitPerProduct: num(s.limit_per_product) || 1,
    slots: ((data.slots ?? []) as Row[]).map((x) => ({ id: str(x.id), slot: str(x.slot) as StoreSlot['slot'], image: str(x.image), link: str(x.link) || null, caption: str(x.caption) })),
    products: ((data.products ?? []) as Row[]).map((p) => ({
      id: str(p.id),
      name: str(p.name),
      description: str(p.description),
      image: str(p.image) || null,
      price: num(p.price),
      soldOut: p.sold_out === true,
      left: p.left === null || p.left === undefined ? null : num(p.left),
      isNew: p.is_new === true,
      mine: num(p.mine),
    })),
  };
}

export async function buyProduct(productId: string, locationId: string): Promise<void> {
  await call('fp_buy_product', { p_product: productId, p_location: locationId });
}

// ---- Owner and admin ------------------------------------------------------

export interface OwnerProduct {
  id: string;
  name: string;
  description: string;
  image: string | null;
  price: number;
  stock: number | null;
  active: boolean;
  /** True once an announcement has covered it. */
  announced: boolean;
  orders: number;
}

export async function ownerListProducts(): Promise<OwnerProduct[]> {
  return (((await call('owner_fp_products')) ?? []) as Row[]).map((r) => ({
    id: str(r.id),
    name: str(r.name),
    description: str(r.description),
    image: str(r.image_path) || null,
    price: num(r.fp_price),
    stock: r.stock === null || r.stock === undefined ? null : num(r.stock),
    active: r.active === true,
    announced: r.announced === true,
    orders: num(r.orders),
  }));
}

export async function ownerSaveProduct(p: { id: string | null; name: string; description: string; image: string | null; price: number; stock: number | null; active: boolean }): Promise<void> {
  await call('owner_save_fp_product', { p_id: p.id, p_name: p.name, p_description: p.description, p_image: p.image ?? '', p_price: p.price, p_stock: p.stock, p_active: p.active });
}

export async function ownerDeleteProduct(id: string): Promise<void> {
  await call('owner_delete_fp_product', { p_id: id });
}

/** Sends ONE notification to everyone about every product added since the last announcement. Returns how many it covered. */
export async function ownerPushAnnouncement(): Promise<number> {
  return num(await call('owner_push_fp_announcement'));
}

export interface StoreSettings {
  open: boolean;
  sponsorMode: 'snacktic' | 'outside';
  sponsorName: string;
  primary: string;
  accent: string;
  newHours: number;
  limitPerProduct: number;
}

export async function ownerGetSettings(): Promise<StoreSettings> {
  const data = (await call('owner_get_fp_store_settings')) as Row[] | Row | null;
  const r = (Array.isArray(data) ? data[0] : data) ?? {};
  return {
    open: r.store_open !== false,
    sponsorMode: r.sponsor_mode === 'outside' ? 'outside' : 'snacktic',
    sponsorName: str(r.sponsor_name) || 'Snacktic',
    primary: str(r.primary_color) || CLOSED.primary,
    accent: str(r.accent_color) || CLOSED.accent,
    newHours: num(r.new_hours) || 48,
    limitPerProduct: num(r.limit_per_product) || 1,
  };
}

export async function ownerSetSettings(s: StoreSettings): Promise<void> {
  await call('owner_set_fp_store_settings', { p_open: s.open, p_mode: s.sponsorMode, p_name: s.sponsorName, p_primary: s.primary, p_accent: s.accent, p_new_hours: s.newHours, p_limit: s.limitPerProduct });
}

export interface OwnerSlot {
  id: string;
  slot: StoreSlot['slot'];
  order: number;
  image: string;
  link: string;
  caption: string;
  active: boolean;
}

export async function ownerListSlots(): Promise<OwnerSlot[]> {
  return (((await call('owner_fp_slots')) ?? []) as Row[]).map((r) => ({ id: str(r.id), slot: str(r.slot) as StoreSlot['slot'], order: num(r.sort_pos), image: str(r.image_path), link: str(r.link_url), caption: str(r.caption), active: r.active === true }));
}

export async function ownerSaveSlot(s: { id: string | null; slot: StoreSlot['slot']; order: number; image: string; link: string; caption: string; active: boolean }): Promise<void> {
  await call('owner_save_fp_slot', { p_id: s.id, p_slot: s.slot, p_position: s.order, p_image: s.image, p_link: s.link, p_caption: s.caption, p_active: s.active });
}

export async function ownerDeleteSlot(id: string): Promise<void> {
  await call('owner_delete_fp_slot', { p_id: id });
}

export interface FpOrder {
  id: string;
  username: string;
  product: string;
  price: number;
  status: 'pending' | 'fulfilled' | 'cancelled';
  createdAt: string;
  phone: string;
  place: string;
}

export async function listFpOrders(): Promise<FpOrder[]> {
  return (((await call('admin_list_fp_orders')) ?? []) as Row[]).map((r) => ({
    id: str(r.id),
    username: str(r.username),
    product: str(r.product_name),
    price: num(r.fp_price),
    status: r.status === 'fulfilled' || r.status === 'cancelled' ? r.status : 'pending',
    createdAt: str(r.created_at),
    phone: str(r.phone),
    place: str(r.delivery_place),
  }));
}

/** Returns what happened: fulfilled, cancelled_refunded or cancelled_no_refund. */
export async function setFpOrderStatus(id: string, status: 'fulfilled' | 'cancelled'): Promise<string> {
  return str(await call('admin_set_fp_order_status', { p_id: id, p_status: status }));
}
