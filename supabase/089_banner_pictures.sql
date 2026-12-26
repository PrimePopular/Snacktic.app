-- 089: a profile banner can be the person's own picture (stored as "img:<path>") as well as a colour key.
-- Run after 088. Safe to run twice.
alter table public.profiles drop constraint if exists profiles_banner_ok;
alter table public.profiles add constraint profiles_banner_ok
  check (banner is null or banner ~ '^[a-z]{3,12}$' or banner ~ '^img:[A-Za-z0-9/_.-]{5,120}$');
notify pgrst, 'reload schema';
