import { supabase } from '../../services/database';

export type Rarity = 'common' | 'rare' | 'epic' | 'legendary';
export interface ShopBanner { slug: string; price: number; rarity: Rarity; left: number | null; endsAt: string | null; owned: boolean }
export interface OwnerBanner { slug: string; price: number; rarity: Rarity; stock: number | null; sold: number; startsAt: string | null; endsAt: string | null; active: boolean }

async function rpc<T>(name: string, args?: Record<string, unknown>): Promise<T> {
  if (!supabase) throw new Error('Not connected.');
  const { data, error } = await supabase.rpc(name, args);
  if (error) throw new Error(error.message);
  return data as T;
}

export async function listShopBanners(): Promise<ShopBanner[]> {
  try { return (await rpc<ShopBanner[]>('banner_shop_list')) ?? []; } catch { return []; }
}
export async function myBanners(): Promise<string[]> {
  try { return (await rpc<string[]>('my_banners')) ?? []; } catch { return []; }
}
export async function buyBanner(slug: string): Promise<void> { await rpc<string>('buy_banner', { p_slug: slug }); }
export async function ownerBannerList(): Promise<OwnerBanner[]> { return (await rpc<OwnerBanner[]>('owner_banner_list')) ?? []; }
export async function ownerSetBanner(b: { slug: string; price: number; rarity: Rarity; stock: number | null; starts: string | null; ends: string | null; active: boolean }): Promise<void> {
  await rpc<void>('owner_set_banner', { p_slug: b.slug, p_price: b.price, p_rarity: b.rarity, p_stock: b.stock, p_starts: b.starts, p_ends: b.ends, p_active: b.active });
}
