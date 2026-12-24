/** The feed ("Spread"). Part 1: posts with pictures and real views. See supabase/077_feed.sql. */
import { supabase } from '../../services/database';

export interface SpreadPost {
  id: string; authorId: string; username: string; avatarUrl: string | null; body: string; images: string[]; createdAt: string;
  edited: boolean; mine: boolean; showViews: boolean;
  /** null when the number is hidden from this reader. */
  views: number | null;
}
export interface OwnerSpreadPost {
  id: string; username: string; body: string; createdAt: string; realViews: number; shownViews: number; boostTotal: number; boostDays: number;
  showViews: boolean; deleted: boolean; viewsFrom: number;
}
export const SPREAD_PAGE = 20;

function client() {
  if (!supabase) throw new Error('The database is not connected yet.');
  return supabase;
}
async function call<T>(fn: string, args?: Record<string, unknown>): Promise<T> {
  const { data, error } = await client().rpc(fn, args);
  if (error) throw new Error(error.message.includes('function') ? 'The feed is not set up yet (supabase/077 has not been run).' : error.message);
  return data as T;
}
export const imageUrl = (path: string) => client().storage.from('feed').getPublicUrl(path).data.publicUrl;

interface Row {
  id: string; author_id: string; username: string; avatar_url: string | null; body: string; images: string[]; created_at: string;
  edited: boolean; mine: boolean; show_views: boolean; shown_views: number | null;
}
export async function listSpread(before?: string): Promise<SpreadPost[]> {
  const rows = await call<Row[] | null>('feed_list', { p_limit: SPREAD_PAGE, p_before: before ?? null });
  return (rows ?? []).map((r) => ({
    id: r.id, authorId: r.author_id, username: r.username, avatarUrl: r.avatar_url, body: r.body, images: r.images ?? [], createdAt: r.created_at,
    edited: r.edited, mine: r.mine, showViews: r.show_views, views: r.shown_views,
  }));
}

/** Shrinks a picture to at most 1080px wide and about 150 to 300 KB before it leaves the phone. */
async function shrink(file: File): Promise<Blob> {
  const bmp = await createImageBitmap(file);
  const scale = Math.min(1, 1080 / Math.max(bmp.width, bmp.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bmp.width * scale);
  canvas.height = Math.round(bmp.height * scale);
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('This browser cannot resize pictures.');
  ctx.drawImage(bmp, 0, 0, canvas.width, canvas.height);
  for (const q of [0.82, 0.7, 0.58, 0.46]) {
    const blob = await new Promise<Blob | null>((res) => canvas.toBlob(res, 'image/jpeg', q));
    if (blob && blob.size <= 380_000) return blob;
  }
  throw new Error('That picture is too big. Try a smaller one.');
}

export async function createSpreadPost(userId: string, body: string, files: File[]): Promise<void> {
  const paths: string[] = [];
  for (const f of files.slice(0, 4)) {
    if (!f.type.startsWith('image/')) throw new Error('Only pictures for now.');
    const blob = await shrink(f);
    const path = `${userId}/${Date.now()}-${paths.length}.jpg`;
    const up = await client().storage.from('feed').upload(path, blob, { contentType: 'image/jpeg' });
    if (up.error) throw new Error(up.error.message.toLowerCase().includes('bucket') ? 'Pictures are not set up yet (run supabase/077).' : up.error.message);
    paths.push(path);
  }
  await call('feed_create_post', { p_body: body, p_images: paths });
}

export const editSpreadPost = (id: string, body: string) => call<void>('feed_edit_post', { p_id: id, p_body: body });
export const deleteSpreadPost = (id: string) => call<void>('feed_delete_post', { p_id: id });
export const setSpreadShowViews = (id: string, show: boolean) => call<void>('feed_set_show_views', { p_id: id, p_show: show });
export async function recordSpreadViews(ids: string[]): Promise<void> {
  if (!supabase || ids.length === 0) return;
  try { await call('feed_record_views', { p_ids: ids }); } catch { /* views are best effort */ }
}

interface OwnerRow {
  id: string; username: string; body: string; created_at: string; real_views: number; shown_views: number; boost_total: number; boost_days: number;
  show_views: boolean; deleted: boolean; views_from: number;
}
export async function ownerSpreadOverview(): Promise<OwnerSpreadPost[]> {
  const rows = await call<OwnerRow[] | null>('owner_feed_overview');
  return (rows ?? []).map((r) => ({ id: r.id, username: r.username, body: r.body, createdAt: r.created_at, realViews: r.real_views, shownViews: r.shown_views, boostTotal: r.boost_total, boostDays: Number(r.boost_days), showViews: r.show_views, deleted: r.deleted, viewsFrom: r.views_from }));
}
export const ownerSpreadBoost = (id: string, total: number, days: number) => call<void>('owner_feed_boost', { p_id: id, p_total: total, p_days: days });
export const ownerSpreadViewsFrom = (n: number) => call<void>('owner_set_feed_views_from', { p_n: n });
