-- A discount voucher shows the vendor item's real price in naira and the percent the voucher takes off.
-- (The cost in points is still the reward's normal price. This only adds what the student sees.)
alter table public.rewards add column if not exists item_price_naira integer check (item_price_naira is null or item_price_naira > 0);
alter table public.rewards add column if not exists voucher_percent integer check (voucher_percent is null or voucher_percent between 1 and 99);
notify pgrst, 'reload schema';
