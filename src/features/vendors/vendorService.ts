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

// ---- Offers and vouchers
export interface Deal { offerId: string; business: string; title: string; details: string; discount: string; endsAt: string | null; spotsLeft: number | null; myCode: string | null; myStatus: 'unused' | 'used' | 'expired' | null }
export interface Voucher { code: string; business: string; whatsapp: string; title: string; discount: string; expiresAt: string }
export interface VendorOffer { offerId: string; title: string; discount: string; endsAt: string | null; active: boolean; claimed: number; used: number }
export interface CheckedVoucher { code: string; title: string; discount: string; username: string; status: 'valid' | 'used' | 'expired'; expiresAt: string; usedAt: string | null }
export interface OwnerOffer { offerId: string; vendorId: string; business: string; title: string; discount: string; endsAt: string | null; active: boolean; claimed: number; used: number }

type Row = Record<string, string | number | boolean | null>;

export async function listDeals(): Promise<Deal[]> {
  const rows = await call<Row[]>('list_offers');
  return (rows ?? []).map((r) => ({
    offerId: String(r.offer_id), business: String(r.business), title: String(r.title), details: String(r.details ?? ''), discount: String(r.discount ?? ''),
    endsAt: (r.ends_at as string | null) ?? null, spotsLeft: r.spots_left === null ? null : Number(r.spots_left),
    myCode: (r.my_code as string | null) ?? null, myStatus: (r.my_status as Deal['myStatus']) ?? null,
  }));
}
export async function claimVoucher(offerId: string): Promise<Voucher> {
  const v = await call<{ code: string; business: string; whatsapp: string; title: string; discount: string; expiresAt: string }>('claim_voucher', { p_offer: offerId });
  return { code: v.code, business: v.business, whatsapp: v.whatsapp ?? '', title: v.title, discount: v.discount ?? '', expiresAt: v.expiresAt };
}

/** A WhatsApp link that opens a chat with the vendor and a message already written. Nigerian numbers starting with 0 become +234. */
export function whatsappLink(number: string, message: string): string | null {
  let digits = number.replace(/\D/g, '');
  if (digits.startsWith('0')) digits = `234${digits.slice(1)}`;
  if (digits.length < 8) return null;
  return `https://wa.me/${digits}?text=${encodeURIComponent(message)}`;
}
export const voucherMessage = (v: { code: string; title: string }) => `Hello! I got a voucher on Snacktic for "${v.title}". My code is ${v.code}.`;

export async function getVendorOffers(): Promise<VendorOffer[]> {
  const rows = await call<Row[]>('vendor_my_offers');
  return (rows ?? []).map((r) => ({ offerId: String(r.offer_id), title: String(r.title), discount: String(r.discount ?? ''), endsAt: (r.ends_at as string | null) ?? null, active: Boolean(r.active), claimed: Number(r.claimed), used: Number(r.used) }));
}
export async function checkVoucher(code: string): Promise<CheckedVoucher> {
  const rows = await call<Row[]>('vendor_check_voucher', { p_code: code });
  const r = rows?.[0];
  if (!r) throw new Error('No voucher with that code for your offers');
  return { code: String(r.code), title: String(r.title), discount: String(r.discount ?? ''), username: String(r.username), status: r.status as CheckedVoucher['status'], expiresAt: String(r.expires_at), usedAt: (r.used_at as string | null) ?? null };
}
export const redeemVoucher = (code: string) => call<string>('vendor_redeem_voucher', { p_code: code });

export const ownerSaveOffer = (vendorId: string, title: string, details: string, discount: string, endsAt: string | null, max: number | null) =>
  call<string>('owner_save_offer', { p_vendor: vendorId, p_title: title, p_details: details, p_discount: discount, p_ends: endsAt, p_max: max });
export const ownerSetOfferActive = (offerId: string, active: boolean) => call<void>('owner_set_offer_active', { p_offer: offerId, p_active: active });
export async function ownerOffers(): Promise<OwnerOffer[]> {
  const rows = await call<Row[]>('owner_offers');
  return (rows ?? []).map((r) => ({ offerId: String(r.offer_id), vendorId: String(r.vendor_id), business: String(r.business), title: String(r.title), discount: String(r.discount ?? ''), endsAt: (r.ends_at as string | null) ?? null, active: Boolean(r.active), claimed: Number(r.claimed), used: Number(r.used) }));
}
