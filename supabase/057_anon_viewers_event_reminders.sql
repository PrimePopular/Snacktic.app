-- 057: a view now counts once per student per post (opening a post again no longer adds to it).
-- Old counts stay as they are. Safe to run more than once.

create table if not exists public.anon_post_views (
  post_id uuid not null references public.anon_posts(id) on delete cascade,
  user_id uuid not null,
  primary key (post_id, user_id)
);
alter table public.anon_post_views enable row level security;
revoke all on public.anon_post_views from public, anon, authenticated;

create or replace function public.anon_record_views(p_ids uuid[]) returns void
language plpgsql security definer set search_path = public
as $$
begin
  if auth.uid() is null then return; end if;
  with fresh as (
    insert into public.anon_post_views (post_id, user_id)
      select p.id, auth.uid() from public.anon_posts p where p.id = any (p_ids[1:50]) and p.status = 'live'
      on conflict do nothing
      returning post_id
  )
  update public.anon_posts a set views = a.views + 1 from fresh f where a.id = f.post_id;
end;
$$;
revoke all on function public.anon_record_views(uuid[]) from public, anon;
grant execute on function public.anon_record_views(uuid[]) to authenticated;

-- Reminders for saved events: the app sends the ids of the events a student saved; any that start within
-- the next 2 days get one reminder message each (never twice).
create table if not exists public.event_reminders (
  user_id uuid not null,
  event_id uuid not null references public.events(id) on delete cascade,
  primary key (user_id, event_id)
);
alter table public.event_reminders enable row level security;
revoke all on public.event_reminders from public, anon, authenticated;

create or replace function public.remind_saved_events(p_ids uuid[]) returns integer
language plpgsql security definer set search_path = public
as $$
declare v_count integer := 0;
begin
  if auth.uid() is null then return 0; end if;
  with due as (
    insert into public.event_reminders (user_id, event_id)
      select auth.uid(), e.id from public.events e
      where e.id = any (p_ids[1:200]) and e.published and e.starts_at > now() and e.starts_at <= now() + interval '2 days'
      on conflict do nothing
      returning event_id
  ), ins as (
    insert into public.notifications (user_id, title, body, link)
      select auth.uid(), 'Coming up: ' || e.name,
             'Starts ' || to_char(e.starts_at at time zone 'Africa/Lagos', 'Dy DD Mon, HH12:MI AM') || coalesce(' · ' || nullif(e.location_text, ''), ''),
             '/saved'
      from due d join public.events e on e.id = d.event_id
      returning 1
  )
  select count(*) into v_count from ins;
  return v_count;
end;
$$;
revoke all on function public.remind_saved_events(uuid[]) from public, anon;
grant execute on function public.remind_saved_events(uuid[]) to authenticated;
