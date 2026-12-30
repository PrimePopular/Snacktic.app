-- 113: Profile style. Accent colour, name font, layout, card look, a status line, a pinned badge and an entrance.
-- Stored as a small JSON object on the profile. set_my_style keeps only values from the allowed lists.

alter table public.profiles add column if not exists style jsonb not null default '{}'::jsonb;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'profiles_style_small') then
    alter table public.profiles add constraint profiles_style_small check (pg_column_size(style) < 700);
  end if;
end $$;

create or replace function public.set_my_style(p_style jsonb) returns void
language plpgsql security definer set search_path = public
as $$
declare
  s jsonb := coalesce(p_style, '{}'::jsonb);
  v jsonb;
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  if jsonb_typeof(s) <> 'object' then raise exception 'Bad style'; end if;
  v := jsonb_strip_nulls(jsonb_build_object(
    'accent', case when s->>'accent' = any (array['orange','pink','lilac','mint','sky','lemon','coral','sand']) then s->>'accent' end,
    'font',   case when s->>'font'   = any (array['round','serif','mono','hand','bold']) then s->>'font' end,
    'align',  case when s->>'align'  = any (array['center','left']) then s->>'align' end,
    'card',   case when s->>'card'   = any (array['bold','flat','tint']) then s->>'card' end,
    'intro',  case when s->>'intro'  = any (array['none','rise','pop']) then s->>'intro' end,
    'status', nullif(left(btrim(coalesce(s->>'status', '')), 60), ''),
    'pin',    case when coalesce(s->>'pin', '') ~ '^(earned|special|gallery):[A-Za-z0-9_-]{1,60}$' then s->>'pin' end));
  update public.profiles set style = v where id = auth.uid();
end;
$$;
revoke all on function public.set_my_style(jsonb) from public, anon;
grant execute on function public.set_my_style(jsonb) to authenticated;

-- The public face now also carries the style. Never an email.
drop function if exists public.feed_profile(uuid);
create or replace function public.feed_profile(p_user uuid)
returns table (user_id uuid, username text, bio text, banner text, avatar_url text, posts integer, reposts integer, style jsonb)
language sql stable security definer set search_path = public
as $$
  select p.id, coalesce(nullif(p.username, ''), 'Student'), coalesce(p.bio, ''), p.banner, p.avatar_url,
         (select count(*)::integer from public.feed_posts f where f.author_id = p.id and not f.as_snacktic and f.deleted_at is null),
         (select count(*)::integer from public.feed_reposts r where r.user_id = p.id),
         case when p.role = 'owner' then '{}'::jsonb else p.style end
    from public.profiles p where p.id = p_user and auth.uid() is not null
$$;
revoke all on function public.feed_profile(uuid) from public, anon;
grant execute on function public.feed_profile(uuid) to authenticated;
notify pgrst, 'reload schema';
