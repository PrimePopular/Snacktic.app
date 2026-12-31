import { supabase } from '../../services/database';
import type { StyleKind } from './catalog';

export type Rarity = 'common' | 'rare' | 'epic' | 'legendary';
export interface ShopItem { slug: string; kind: StyleKind; price: number; rarity: Rarity; left: number | null; owned: boolean; forSale: boolean }
export interface OwnerItem { slug: string; kind: StyleKind; price: number; rarity: Rarity; stock: number | null; sold: number; active: boolean }

async function rpc<T>(name: string, args?: Record<string, unknown>): Promise<T> {
  if (!supabase) throw new Error('Not connected.');
  const { data, error } = await supabase.rpc(name, args);
  if (error) throw new Error(error.message.includes('schema cache') || error.message.includes('Could not find the function') ? 'Run supabase/115_style_shop.sql first.' : error.message);
  return data as T;
}
/** Everything for sale (or already yours). Empty list if the shop is not set up yet. */
export async function listStyleItems(): Promise<ShopItem[]> { try { return (await rpc<ShopItem[]>('style_shop_list')) ?? []; } catch { return []; } }
export async function buyStyle(slug: string): Promise<void> { await rpc<string>('buy_style', { p_slug: slug }); }
export async function equipStyle(kind: StyleKind, slug: string | null): Promise<void> { await rpc<void>('equip_style', { p_kind: kind, p_slug: slug }); window.dispatchEvent(new Event('snacktic:style-changed')); }
export async function setCustomColor(hex: string): Promise<void> { await rpc<void>('set_custom_color', { p_hex: hex }); window.dispatchEvent(new Event('snacktic:style-changed')); }
export async function setMyStatus(text: string): Promise<void> { await rpc<void>('set_my_status', { p_status: text }); window.dispatchEvent(new Event('snacktic:style-changed')); }
export async function setMyPin(pin: string | null): Promise<void> { await rpc<void>('set_my_pin', { p_pin: pin }); window.dispatchEvent(new Event('snacktic:style-changed')); }
export async function ownerStyleList(): Promise<OwnerItem[]> { return (await rpc<OwnerItem[]>('owner_style_list')) ?? []; }
export async function ownerSetStyleItem(slug: string, price: number, stock: number | null, active: boolean): Promise<void> { await rpc<void>('owner_set_style_item', { p_slug: slug, p_price: price, p_stock: stock, p_active: active }); }
export async function ownerSetStyleKind(kind: StyleKind, active: boolean): Promise<void> { await rpc<void>('owner_set_style_kind', { p_kind: kind, p_active: active }); }

// How an author's posts should look. One quick lookup for everyone on screen, remembered for the visit.
const pstCache = new Map<string, string | null>();
let pstQueue: { id: string; done: (v: string | null) => void }[] = [];
let pstTimer = 0;
export function authorPostStyle(id: string): Promise<string | null> {
  if (pstCache.has(id)) return Promise.resolve(pstCache.get(id) ?? null);
  return new Promise((resolve) => {
    pstQueue.push({ id, done: resolve });
    if (pstTimer) return;
    pstTimer = window.setTimeout(async () => {
      const batch = pstQueue; pstQueue = []; pstTimer = 0;
      const ids = Array.from(new Set(batch.map((b) => b.id)));
      let rows: { user_id: string; post_style: string | null }[] = [];
      try { rows = (await rpc<{ user_id: string; post_style: string | null }[]>('feed_author_styles', { p_ids: ids })) ?? []; } catch { /* no looks until 116 is run */ }
      for (const id2 of ids) pstCache.set(id2, rows.find((r) => r.user_id === id2)?.post_style ?? null);
      batch.forEach((b) => b.done(pstCache.get(b.id) ?? null));
    }, 40);
  });
}

/** Go back to the photo you uploaded yourself, if there is one. */
export async function restoreMyPhoto(userId: string): Promise<string | null> {
  if (!supabase) return 'Not connected.';
  const url = supabase.storage.from('avatars').getPublicUrl(`${userId}/avatar.jpg`).data.publicUrl;
  try { const r = await fetch(url, { method: 'HEAD' }); if (!r.ok) return 'You have not uploaded a photo yet. Add one in Edit profile.'; } catch { return 'Could not reach your photo.'; }
  const { error } = await supabase.from('profiles').update({ avatar_url: `${url}?v=${Date.now()}` }).eq('id', userId);
  if (error) return error.message;
  window.dispatchEvent(new Event('snacktic:look-changed'));
  return null;
}
