-- 102: two more banners in the shop (Phoenix Bloom, Christmas Window). Both start switched off: set price, rarity, limit and dates in Admin > Banners.
insert into public.banner_shop (slug, price, rarity, active) values
  ('phoenix-bloom', 2000, 'legendary', false),
  ('christmas-window', 800, 'epic', false)
on conflict (slug) do nothing;
