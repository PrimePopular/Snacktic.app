-- 094: people can say what they are into. Run after 093. Safe to run twice.
-- New people are asked once ("What are you into?"). The picks are a steady boost on top of what their likes teach the Feed.
-- They can change the picks any time in Profile > Settings > Your feed.

create table if not exists public.interest_picks (user_id uuid not null references public.profiles (id) on delete cascade, topic text not null, primary key (user_id, topic));
alter table public.interest_picks enable row level security;
revoke all on public.interest_picks from anon, authenticated;
create table if not exists public.interest_asked (user_id uuid primary key references public.profiles (id) on delete cascade, asked_at timestamptz not null default now());
alter table public.interest_asked enable row level security;
revoke all on public.interest_asked from anon, authenticated;

create or replace function public.my_interest_state() returns jsonb
language sql stable security definer set search_path = public
as $$
  select jsonb_build_object('asked', exists (select 1 from public.interest_asked where user_id = auth.uid()),
                            'picks', (select coalesce(jsonb_agg(topic order by topic), '[]'::jsonb) from public.interest_picks where user_id = auth.uid()));
$$;

-- Replaces the person's picks. An empty list with p_skip = true just records that they were asked.
create or replace function public.set_my_interests(p_topics text[], p_skip boolean default false) returns void
language plpgsql security definer set search_path = public
as $$
declare uid uuid := auth.uid();
begin
  if uid is null then raise exception 'Sign in first'; end if;
  if not coalesce(p_skip, false) then
    delete from public.interest_picks where user_id = uid;
    insert into public.interest_picks (user_id, topic)
      select uid, t from (select distinct u as t from unnest(p_topics) u) d where exists (select 1 from public.topic_words w where w.topic = d.t);
  end if;
  insert into public.interest_asked (user_id) values (uid) on conflict do nothing;
end $$;

-- A pick is worth a steady 4 points on top of the faded points from likes.
create or replace function public.post_affinity(p_user uuid, p_topics text[]) returns numeric
language sql stable security definer set search_path = public
as $$
  select coalesce((select sum(i.score * power(0.5, extract(epoch from (now() - i.updated_at)) / 86400.0 / 14)) from public.user_interests i where i.user_id = p_user and i.topic = any (p_topics)), 0)
       + 4 * (select count(*) from public.interest_picks k where k.user_id = p_user and k.topic = any (p_topics));
$$;

revoke all on function public.my_interest_state(), public.set_my_interests(text[], boolean) from public, anon;
grant execute on function public.my_interest_state(), public.set_my_interests(text[], boolean) to authenticated;
notify pgrst, 'reload schema';
