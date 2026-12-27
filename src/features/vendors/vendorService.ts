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
export interface OwnerVendor { userId: string; username: string; email: string; business: string; whatsapp: string; termsAccepted: boolean; ads: { id: string; title: string }[]; rewards: { id: string; title: string; active: boolean; liveUntil: string | null }[] }
export async function ownerVendors(): Promise<OwnerVendor[]> {
  const rows = await call<{ user_id: string; username: string; email: string; business: string; whatsapp: string; terms_accepted_at: string | null; ads: { id: string; title: string }[]; rewards: { id: string; title: string; active: boolean; liveUntil: string | null }[] }[]>('owner_vendors');
  return (rows ?? []).map((r) => ({ userId: r.user_id, username: r.username, email: r.email, business: r.business, whatsapp: r.whatsapp, termsAccepted: Boolean(r.terms_accepted_at), ads: r.ads ?? [], rewards: r.rewards ?? [] }));
}
export const ownerMakeVendor = (email: string, business: string, whatsapp: string) => call<string>('owner_make_vendor', { p_email: email, p_business: business, p_whatsapp: whatsapp });
export const ownerRemoveVendor = (userId: string) => call<void>('owner_remove_vendor', { p_user: userId });
export const ownerSetAdVendor = (adId: string, vendorId: string | null) => call<void>('owner_set_ad_vendor', { p_ad: adId, p_vendor: vendorId });

// ---- Vendor rewards and vouchers
export interface Voucher { code: string; title: string; business: string; whatsapp: string; status: 'unused' | 'used' | 'expired' | 'delivered' | 'confirmed' | 'problem'; expiresAt: string; deliveredAt?: string | null }
export interface VendorReward { rewardId: string; title: string; active: boolean; liveUntil: string | null; stock: number | null; bought: number; used: number; endRequested: boolean }
export interface CheckedVoucher { code: string; title: string; username: string; status: 'valid' | 'used' | 'expired' | 'delivered'; expiresAt: string; usedAt: string | null; deliveredAt: string | null }
export interface EndRequest { requestId: string; rewardId: string; reward: string; business: string; reason: string; liveUntil: string | null; createdAt: string }

type Row = Record<string, string | number | boolean | null>;

/** Which rewards are vendor vouchers. Cached for a minute; quietly empty if the database update has not been run. */
let idsCache: { at: number; ids: Set<string> } | null = null;
export async function vendorRewardIds(): Promise<Set<string>> {
  if (idsCache && Date.now() - idsCache.at < 60_000) return idsCache.ids;
  let ids = new Set<string>();
  try {
    const { data, error } = await client().rpc('vendor_reward_ids');
    if (!error && Array.isArray(data)) ids = new Set(data as string[]);
  } catch { /* not set up yet */ }
  idsCache = { at: Date.now(), ids };
  return ids;
}

export async function buyVendorVoucher(rewardId: string): Promise<Voucher> {
  const v = await call<{ code: string; title: string; business: string; whatsapp: string; expiresAt: string }>('buy_vendor_voucher', { p_reward: rewardId });
  idsCache = null;
  return { code: v.code, title: v.title, business: v.business, whatsapp: v.whatsapp ?? '', status: 'unused', expiresAt: v.expiresAt };
}
export async function listMyVouchers(): Promise<Voucher[]> {
  const rows = await call<Row[]>('my_vouchers');
  return (rows ?? []).map((r) => ({ code: String(r.code), title: String(r.title), business: String(r.business ?? ''), whatsapp: String(r.whatsapp ?? ''), status: r.status as Voucher['status'], expiresAt: String(r.expires_at), deliveredAt: (r.delivered_at as string | null) ?? null }));
}

/** A WhatsApp link that opens a chat with the vendor and a message already written. Nigerian numbers starting with 0 become +234. */
export function whatsappLink(number: string, message: string): string | null {
  let digits = number.replace(/\D/g, '');
  if (digits.startsWith('0')) digits = `234${digits.slice(1)}`;
  if (digits.length < 8) return null;
  return `https://wa.me/${digits}?text=${encodeURIComponent(message)}`;
}
export const voucherMessage = (v: { code: string; title: string }) => `Hello! I got your voucher on Snacktic: "${v.title}". My code is ${v.code}.`;

export async function getVendorRewards(): Promise<VendorReward[]> {
  const rows = await call<Row[]>('vendor_my_rewards');
  return (rows ?? []).map((r) => ({ rewardId: String(r.reward_id), title: String(r.title), active: Boolean(r.active), liveUntil: (r.live_until as string | null) ?? null, stock: r.stock === null ? null : Number(r.stock), bought: Number(r.bought), used: Number(r.used), endRequested: Boolean(r.end_requested) }));
}
export const requestEndReward = (rewardId: string, reason: string) => call<'ended' | 'requested'>('vendor_request_end', { p_reward: rewardId, p_reason: reason });
export async function checkVoucher(code: string): Promise<CheckedVoucher> {
  const rows = await call<Row[]>('vendor_check_voucher', { p_code: code });
  const r = rows?.[0];
  if (!r) throw new Error('No voucher with that code for your rewards');
  return { code: String(r.code), title: String(r.title), username: String(r.username), status: r.status as CheckedVoucher['status'], expiresAt: String(r.expires_at), usedAt: (r.used_at as string | null) ?? null, deliveredAt: (r.delivered_at as string | null) ?? null };
}
export const markDelivered = (code: string) => call<string>('vendor_mark_delivered', { p_code: code });
export const confirmDelivery = (code: string, got: boolean) => call<'confirmed' | 'problem'>('student_confirm_delivery', { p_code: code, p_got: got });
export interface DeliverySummary { rewardId: string; title: string; waiting: number; delivered: number; confirmed: number; problems: number }
export async function getDeliverySummary(): Promise<DeliverySummary[]> {
  const rows = await call<Row[]>('vendor_delivery_summary');
  return (rows ?? []).map((r) => ({ rewardId: String(r.reward_id), title: String(r.title), waiting: Number(r.waiting), delivered: Number(r.delivered), confirmed: Number(r.confirmed), problems: Number(r.problems) }));
}
export interface DeliveryProblem { code: string; reward: string; business: string; whatsapp: string; username: string; deliveredAt: string; problemAt: string }
export async function ownerDeliveryProblems(): Promise<DeliveryProblem[]> {
  const rows = await call<Row[]>('owner_delivery_problems');
  return (rows ?? []).map((r) => ({ code: String(r.code), reward: String(r.reward), business: String(r.business ?? ''), whatsapp: String(r.whatsapp ?? ''), username: String(r.username), deliveredAt: String(r.delivered_at), problemAt: String(r.problem_at) }));
}
export const redeemVoucher = (code: string) => call<string>('vendor_redeem_voucher', { p_code: code });

export const ownerSetRewardVendor = (rewardId: string, vendorId: string | null, days: number) => call<void>('owner_set_reward_vendor', { p_reward: rewardId, p_vendor: vendorId, p_days: days });
export async function ownerEndRequests(): Promise<EndRequest[]> {
  const rows = await call<Row[]>('owner_end_requests');
  return (rows ?? []).map((r) => ({ requestId: String(r.request_id), rewardId: String(r.reward_id), reward: String(r.reward), business: String(r.business), reason: String(r.reason), liveUntil: (r.live_until as string | null) ?? null, createdAt: String(r.created_at) }));
}
export const ownerResolveEndRequest = (requestId: string, approve: boolean) => call<void>('owner_resolve_end_request', { p_request: requestId, p_approve: approve });

// ---- Kept only so an old copy of src/pages/home/DealsRow.tsx (update 118) still compiles if a push left it behind.
// Nothing uses these any more. Safe to delete together with DealsRow.tsx.
export interface Deal { offerId: string; business: string; title: string; details: string; discount: string; endsAt: string | null; spotsLeft: number | null; myCode: string | null; myStatus: 'unused' | 'used' | 'expired' | null }
export async function listDeals(): Promise<Deal[]> { return []; }
export async function claimVoucher(_offerId: string): Promise<Voucher> { throw new Error('Vouchers are now bought in the Rewards store.'); }
