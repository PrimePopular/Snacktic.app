-- 076: profile look. A short bio, a banner colour and a profile picture for every account.
-- Run once in the Supabase SQL editor. Safe to run twice. Nothing else changes.
alter table public.profiles add column if not exists bio text;
alter table public.profiles add column if not exists banner text;
alter table public.profiles add column if not exists avatar_url text;

do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'profiles_bio_len') then
    alter table public.profiles add constraint profiles_bio_len check (bio is null or char_length(bio) <= 140);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'profiles_banner_ok') then
    alter table public.profiles add constraint profiles_banner_ok check (banner is null or banner ~ '^[a-z]{3,12}$');
  end if;
end $$;

-- People may change these three on their own row (the existing "update own" rule already limits the row).
grant update (bio, banner, avatar_url) on public.profiles to authenticated;

-- Profile pictures live in a public bucket. Each person can only write inside a folder named after their own id.
do $$ begin
  if to_regclass('storage.buckets') is not null then
    insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
    values ('avatars', 'avatars', true, 400000, array['image/jpeg','image/png','image/webp'])
    on conflict (id) do update set public = true, file_size_limit = 400000, allowed_mime_types = array['image/jpeg','image/png','image/webp'];

    drop policy if exists "avatars read" on storage.objects;
    create policy "avatars read" on storage.objects for select using (bucket_id = 'avatars');
    drop policy if exists "avatars insert own" on storage.objects;
    create policy "avatars insert own" on storage.objects for insert to authenticated
      with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);
    drop policy if exists "avatars update own" on storage.objects;
    create policy "avatars update own" on storage.objects for update to authenticated
      using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);
    drop policy if exists "avatars delete own" on storage.objects;
    create policy "avatars delete own" on storage.objects for delete to authenticated
      using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);
  end if;
end $$;

notify pgrst, 'reload schema';
