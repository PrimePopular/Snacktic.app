import { supabase } from '../../services/database';

function client() {
  if (!supabase) throw new Error('The app is not connected to its database yet.');
  return supabase;
}
async function call<T>(name: string, args?: Record<string, unknown>): Promise<T> {
  const { data, error } = await client().rpc(name, args);
  if (error) throw new Error(error.message);
  return data as T;
}

export interface MyVendor { business: string; whatsapp: string; termsAccepted: boolean }
export interface VendorAd { id: string; title: string; published: boolean; endsAt: string | null; impressions: number; reach: number; clicks: number; uniqueClicks: number; ctr: number }
export interface VendorDay { day: string; views: number; clicks: number }

export const getMyVendor = () => call<MyVendor | null>('my_vendor');
export const acceptVendorTerms = () => call<void>('vendor_accept_terms');

export async function getVendorAds(days: number): Promise<VendorAd[]> {
  const rows = await call<Record<string, string | number | boolean | null>[]>('vendor_my_ads', { p_days: days });
  return (rows ?? []).map((r) => ({
    id: String(r.ad_id), title: String(r.title), published: Boolean(r.published), endsAt: (r.ends_at as string | null) ?? null,
    impressions: Number(r.impressions), reach: Number(r.reach), clicks: Number(r.clicks), uniqueClicks: Number(r.unique_clicks), ctr: Number(r.ctr),
  }));
}
export async function getVendorAdDaily(adId: string, days: number): Promise<VendorDay[]> {
  const rows = await call<{ day: string; views: number | string; clicks: number | string }[]>('vendor_ad_daily', { p_ad: adId, p_days: days });
  return (rows ?? []).map((r) => ({ day: r.day, views: Number(r.views), clicks: Number(r.clicks) }));
}

// Owner
export interface OwnerVendor { userId: string; username: string; email: string; business: string; whatsapp: string; termsAccepted: boolean; ads: { id: string; title: string }[] }
export async function ownerVendors(): Promise<OwnerVendor[]> {
  const rows = await call<{ user_id: string; username: string; email: string; business: string; whatsapp: string; terms_accepted_at: string | null; ads: { id: string; title: string }[] }[]>('owner_vendors');
  return (rows ?? []).map((r) => ({ userId: r.user_id, username: r.username, email: r.email, business: r.business, whatsapp: r.whatsapp, termsAccepted: Boolean(r.terms_accepted_at), ads: r.ads ?? [] }));
}
export const ownerMakeVendor = (email: string, business: string, whatsapp: string) => call<string>('owner_make_vendor', { p_email: email, p_business: business, p_whatsapp: whatsapp });
export const ownerRemoveVendor = (userId: string) => call<void>('owner_remove_vendor', { p_user: userId });
export const ownerSetAdVendor = (adId: string, vendorId: string | null) => call<void>('owner_set_ad_vendor', { p_ad: adId, p_vendor: vendorId });
