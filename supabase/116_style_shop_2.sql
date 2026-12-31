-- 116: More for the Style shop: illustrated avatars, post looks (how YOUR posts look to everyone) and extra colours for text posts.
-- Run after 115. Safe to run twice.

alter table public.style_shop drop constraint if exists style_shop_kind_check;
alter table public.style_shop add constraint style_shop_kind_check check (kind in ('theme', 'background', 'frame', 'decoration', 'layout', 'effect', 'badge', 'avatar', 'poststyle', 'postframe'));
alter table public.style_shop drop constraint if exists style_shop_slug_check;
alter table public.style_shop add constraint style_shop_slug_check check (slug ~ '^[a-z]{2,12}-[a-z0-9-]{2,30}$');

insert into public.style_shop (slug, kind, price, rarity) values
  ('avatar-fox', 'avatar', 500, 'common'), ('avatar-cat', 'avatar', 500, 'common'), ('avatar-frog', 'avatar', 500, 'common'), ('avatar-bear', 'avatar', 500, 'common'),
  ('avatar-panda', 'avatar', 800, 'rare'), ('avatar-owl', 'avatar', 800, 'rare'), ('avatar-ghost', 'avatar', 800, 'rare'), ('avatar-robot', 'avatar', 1200, 'epic'),
  ('pstyle-paper', 'poststyle', 500, 'common'), ('pstyle-ink', 'poststyle', 600, 'common'), ('pstyle-sticker', 'poststyle', 700, 'rare'),
  ('pstyle-neon', 'poststyle', 900, 'rare'), ('pstyle-gold', 'poststyle', 1200, 'epic'), ('pstyle-glass', 'poststyle', 1200, 'epic'),
  ('pframe-sakura', 'postframe', 300, 'common'), ('pframe-mint', 'postframe', 300, 'common'), ('pframe-sunburst', 'postframe', 400, 'common'),
  ('pframe-midnight', 'postframe', 500, 'rare'), ('pframe-ink', 'postframe', 500, 'rare'), ('pframe-gold', 'postframe', 800, 'epic')
on conflict (slug) do nothing;

-- equip_style now also handles avatars (they replace your picture) and post looks. Extra post colours are chosen when you write a post.
create or replace function public.equip_style(p_kind text, p_slug text) returns void
language plpgsql security definer set search_path = public
as $$
declare uid uuid := auth.uid(); k text; s public.style_shop%rowtype;
begin
  if uid is null then raise exception 'Sign in first'; end if;
  if p_kind = 'postframe' then raise exception 'Pick this colour when you write a post'; end if;
  k := case p_kind when 'theme' then 'theme' when 'background' then 'bg' when 'frame' then 'frame' when 'decoration' then 'deco'
                   when 'layout' then 'layout' when 'effect' then 'fx' when 'badge' then 'pin' when 'poststyle' then 'post' when 'avatar' then 'avatar' end;
  if k is null then raise exception 'Unknown kind'; end if;
  if p_slug is null then
    if p_kind = 'avatar' then return; end if;
    update public.profiles set style = style - k where id = uid;
    return;
  end if;
  select * into s from public.style_shop where slug = p_slug and kind = p_kind;
  if not found then raise exception 'Unknown item'; end if;
  if s.price > 0 and not exists (select 1 from public.style_owned where user_id = uid and slug = p_slug) then raise exception 'You do not have this yet'; end if;
  if p_kind = 'avatar' then
    update public.profiles set avatar_url = '/avatars/' || substr(p_slug, 8) || '.svg' where id = uid;
    return;
  end if;
  update public.profiles set style = jsonb_set(style, array[k], to_jsonb(case when p_kind = 'badge' then 'shop:' || p_slug else p_slug end)) where id = uid;
end $$;

-- Only people who own a shop avatar can wear it.
create or replace function public.profiles_check_shop_avatar() returns trigger
language plpgsql security definer set search_path = public
as $$
declare v_slug text;
begin
  if new.avatar_url is not null and new.avatar_url like '/avatars/%' and new.avatar_url is distinct from old.avatar_url then
    v_slug := 'avatar-' || regexp_replace(substr(new.avatar_url, 10), '\.svg$', '');
    if not coalesce((select price = 0 from public.style_shop s where s.slug = v_slug limit 1), false)
       and not exists (select 1 from public.style_owned o where o.user_id = new.id and o.slug = v_slug)
       and not exists (select 1 from public.profiles where id = auth.uid() and role = 'owner') then
      raise exception 'You do not have that avatar';
    end if;
  end if;
  return new;
end $$;
drop trigger if exists profiles_shop_avatar on public.profiles;
create trigger profiles_shop_avatar before update of avatar_url on public.profiles for each row execute function public.profiles_check_shop_avatar();

-- The look of the posts someone writes, for the posts you are looking at. Only a short name comes back.
create or replace function public.feed_author_styles(p_ids uuid[])
returns table (user_id uuid, post_style text)
language sql stable security definer set search_path = public
as $$
  select p.id, p.style ->> 'post' from public.profiles p
  where auth.uid() is not null and p.id = any (p_ids) and p.role <> 'owner' and p.style ? 'post' and not coalesce(p.suspended, false)
$$;
revoke all on function public.feed_author_styles(uuid[]) from public, anon;
grant execute on function public.feed_author_styles(uuid[]) to authenticated;

-- Extra text-post colours (f7 to f12) are for people who bought them. Without them the colour is quietly left off instead of blocking the post.
create or replace function public.feed_post_frame_guard() returns trigger
language plpgsql security definer set search_path = public
as $$
declare f text; need text;
begin
  if coalesce(new.as_snacktic, false) then return new; end if;
  f := substring(new.body from '^\{\{[a-z0-9=,]*f=(f[0-9]+)');
  if f is null then return new; end if;
  need := case f when 'f7' then 'pframe-sakura' when 'f8' then 'pframe-mint' when 'f9' then 'pframe-sunburst'
                 when 'f10' then 'pframe-midnight' when 'f11' then 'pframe-ink' when 'f12' then 'pframe-gold' end;
  if need is null then return new; end if;
  if not exists (select 1 from public.style_owned where user_id = new.author_id and slug = need) then
    new.body := regexp_replace(new.body, ',?f=' || f, '');
  end if;
  return new;
end $$;
drop trigger if exists feed_posts_frame_guard on public.feed_posts;
create trigger feed_posts_frame_guard before insert or update of body on public.feed_posts for each row execute function public.feed_post_frame_guard();
notify pgrst, 'reload schema';
