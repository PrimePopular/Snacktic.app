-- Update 063: news likes. Run once in the Supabase SQL Editor (safe to run again).
-- Each signed-in student can like a story once. The count is kept on the story so everyone's feed can use it:
-- stories many students like are shown to more people, as a full card.

alter table public.news_items add column if not exists like_count integer not null default 0;

create table if not exists public.news_likes (
  news_id uuid not null references public.news_items(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (news_id, user_id)
);

alter table public.news_likes enable row level security;
drop policy if exists "news likes read own" on public.news_likes;
create policy "news likes read own" on public.news_likes for select to authenticated using (user_id = auth.uid());
drop policy if exists "news likes add own" on public.news_likes;
create policy "news likes add own" on public.news_likes for insert to authenticated with check (user_id = auth.uid());
drop policy if exists "news likes remove own" on public.news_likes;
create policy "news likes remove own" on public.news_likes for delete to authenticated using (user_id = auth.uid());

create or replace function public.news_like_changed() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    update public.news_items set like_count = like_count + 1 where id = new.news_id;
  else
    update public.news_items set like_count = greatest(0, like_count - 1) where id = old.news_id;
  end if;
  return null;
end;
$$;

drop trigger if exists news_like_count on public.news_likes;
create trigger news_like_count after insert or delete on public.news_likes for each row execute function public.news_like_changed();
