import type { Reward } from '../points';

/** For a discount voucher: what the item really costs, and what the student pays the vendor with the voucher. */
export function voucherDeal(r: Reward): { was: number; pay: number; percent: number } | null {
  if (r.itemPriceNaira === null || r.voucherPercent === null) return null;
  return { was: r.itemPriceNaira, pay: Math.round((r.itemPriceNaira * (100 - r.voucherPercent)) / 100), percent: r.voucherPercent };
}
export const naira = (n: number): string => `₦${n.toLocaleString()}`;
