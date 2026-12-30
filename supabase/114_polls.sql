-- 114: Polls. The question and 2 to 4 options live at the end of the post text, after a line that says [[poll]].
-- Votes are final, one per person, and nobody can see who voted for what. Results show only after you vote.

create table if not exists public.feed_poll_votes (
  post_id uuid not null references public.feed_posts (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  choice smallint not null check (choice between 0 and 3),
  created_at timestamptz not null default now(),
  primary key (post_id, user_id)
);
alter table public.feed_poll_votes enable row level security;
revoke all on public.feed_poll_votes from anon, authenticated;

-- How many options a post's text holds (0 means no poll).
create or replace function public.poll_option_count(p_body text) returns integer
language sql immutable
as $$
  select case
    when position(E'\n[[poll]]\n' in coalesce(p_body, '')) = 0 then 0
    else case when n >= 2 then least(n, 4) else 0 end
  end
  from (select (select count(*) from regexp_split_to_table(substr(p_body, position(E'\n[[poll]]\n' in p_body) + 10), E'\n') l where btrim(l) <> '')::integer as n) x
$$;

-- Results come back only to people who have voted, and to the person who wrote the post.
create or replace function public.poll_results(p_post uuid)
returns table (choice integer, votes bigint, mine boolean)
language plpgsql stable security definer set search_path = public
as $$
declare uid uuid := auth.uid(); v_author uuid; v_body text;
begin
  if uid is null then return; end if;
  select author_id, body into v_author, v_body from public.feed_posts where id = p_post and deleted_at is null;
  if v_author is null or public.poll_option_count(v_body) = 0 then return; end if;
  if v_author <> uid and not exists (select 1 from public.feed_poll_votes where post_id = p_post and user_id = uid) then return; end if;
  return query
    select g.c, coalesce(count(v.user_id), 0)::bigint, coalesce(bool_or(v.user_id = uid), false)
    from generate_series(0, public.poll_option_count(v_body) - 1) g(c)
    left join public.feed_poll_votes v on v.post_id = p_post and v.choice = g.c
    group by g.c order by g.c;
end;
$$;

create or replace function public.poll_vote(p_post uuid, p_choice integer) returns void
language plpgsql security definer set search_path = public
as $$
declare uid uuid := auth.uid(); v_author uuid; v_body text;
begin
  if uid is null then raise exception 'Sign in first'; end if;
  if coalesce((select suspended from public.profiles where id = uid), false) then raise exception 'Your account is suspended'; end if;
  select author_id, body into v_author, v_body from public.feed_posts where id = p_post and deleted_at is null;
  if v_author is null or public.poll_option_count(v_body) = 0 then raise exception 'That poll is not available'; end if;
  if v_author = uid then raise exception 'You cannot vote on your own poll'; end if;
  if p_choice is null or p_choice < 0 or p_choice >= public.poll_option_count(v_body) then raise exception 'Pick one of the options'; end if;
  insert into public.feed_poll_votes (post_id, user_id, choice) values (p_post, uid, p_choice) on conflict do nothing;
end;
$$;

revoke all on function public.poll_results(uuid), public.poll_vote(uuid, integer) from public, anon;
grant execute on function public.poll_results(uuid), public.poll_vote(uuid, integer) to authenticated;
notify pgrst, 'reload schema';
