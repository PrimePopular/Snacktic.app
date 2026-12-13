-- 053: students can submit events; admins approve them before they appear.
-- Submissions live in their own table, so the public events list never shows who posted. Safe to run more than once.

create table if not exists public.event_submissions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 3 and 120),
  description text not null default '' check (char_length(description) <= 2000),
  category_id integer references public.event_categories (id),
  starts_at timestamptz not null,
  expires_at timestamptz not null,
  location_text text not null default '' check (char_length(location_text) <= 200),
  contact_name text not null default '' check (char_length(contact_name) <= 80),
  contact_phone text not null default '' check (char_length(contact_phone) <= 30),
  contact_link text not null default '' check (char_length(contact_link) <= 300),
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  reject_reason text not null default '',
  image_path text,                     -- the picture the student chose (kept in the event-images bucket under submissions/)
  points integer not null default 0 check (points between 0 and 50),  -- set by the admin when approving
  event_id uuid,                       -- the published event, once approved
  created_at timestamptz not null default now(),
  reviewed_at timestamptz,
  check (expires_at > starts_at)
);
alter table public.event_submissions add column if not exists image_path text;
alter table public.event_submissions add column if not exists points integer not null default 0;
create index if not exists event_submissions_status_idx on public.event_submissions (status, created_at);
alter table public.event_submissions enable row level security;

-- Students see only their own; admins see all. Nobody writes directly: the functions below do it.
drop policy if exists event_submissions_read on public.event_submissions;
create policy event_submissions_read on public.event_submissions for select to authenticated
  using (user_id = auth.uid() or public.is_admin());
revoke insert, update, delete on public.event_submissions from authenticated, anon;
grant select on public.event_submissions to authenticated;

-- Student: send an event for approval. Name, description, picture, type, start, end and place are all required.
-- At most 3 waiting at a time, so nobody floods the admins.
drop function if exists public.submit_event(text, text, integer, timestamptz, timestamptz, text, text, text, text);
create or replace function public.submit_event(
  p_name text, p_description text, p_category_id integer, p_starts_at timestamptz, p_expires_at timestamptz,
  p_location text, p_contact_name text, p_contact_phone text, p_contact_link text, p_image_path text
) returns uuid
language plpgsql security definer set search_path = public
as $$
declare v_id uuid;
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  if char_length(btrim(coalesce(p_name, ''))) < 3 then raise exception 'Give your event a name'; end if;
  if char_length(btrim(coalesce(p_description, ''))) < 10 then raise exception 'Describe your event (at least a sentence)'; end if;
  if char_length(btrim(coalesce(p_location, ''))) < 2 then raise exception 'Say where it is'; end if;
  if p_category_id is null then raise exception 'Choose a type for your event'; end if;
  if p_image_path is null or p_image_path !~ '^submissions/[0-9a-fA-F-]{36}\.(webp|jpg)$' then raise exception 'Add a picture for your event'; end if;
  if (select count(*) from public.event_submissions where user_id = auth.uid() and status = 'pending') >= 3 then
    raise exception 'You already have 3 events waiting for approval. Please wait for them to be reviewed.';
  end if;
  if p_expires_at <= now() then raise exception 'The event must end in the future'; end if;
  if coalesce(p_contact_link, '') <> '' and p_contact_link !~* '^https?://' then raise exception 'The link must start with https://'; end if;
  insert into public.event_submissions (user_id, name, description, category_id, starts_at, expires_at, location_text, contact_name, contact_phone, contact_link, image_path)
  values (auth.uid(), btrim(p_name), btrim(p_description), p_category_id, p_starts_at, p_expires_at,
          btrim(p_location), btrim(coalesce(p_contact_name, '')), btrim(coalesce(p_contact_phone, '')), btrim(coalesce(p_contact_link, '')), p_image_path)
  returning id into v_id;
  return v_id;
end;
$$;

-- Student: take their event back. Students cannot edit, only delete. If it was already published, it disappears too.
create or replace function public.delete_my_event_submission(p_id uuid) returns void
language plpgsql security definer set search_path = public
as $$
declare v public.event_submissions%rowtype;
begin
  select * into v from public.event_submissions where id = p_id and user_id = auth.uid();
  if not found then raise exception 'Event not found'; end if;
  if v.event_id is not null then delete from public.events where id = v.event_id; end if;
  delete from public.event_submissions where id = p_id;
end;
$$;

-- Admin: approve (publishes it, with the category and points you choose) or reject (with a reason). The student is told either way.
drop function if exists public.admin_review_event(uuid, boolean, text);
create or replace function public.admin_review_event(p_id uuid, p_approve boolean, p_reason text default null, p_category_id integer default null, p_points integer default null)
returns void
language plpgsql security definer set search_path = public
as $$
declare
  v public.event_submissions%rowtype;
  v_event uuid;
  v_reason text := left(btrim(coalesce(p_reason, '')), 250);
  v_category integer;
  v_points integer := greatest(0, least(50, coalesce(p_points, 0)));
begin
  if not coalesce(public.is_admin(), false) then raise exception 'Admins only'; end if;
  select * into v from public.event_submissions where id = p_id for update;
  if not found then raise exception 'Submission not found'; end if;
  if v.status <> 'pending' then raise exception 'This one was already reviewed'; end if;
  v_category := coalesce(p_category_id, v.category_id);

  if p_approve then
    insert into public.events (name, description, category_id, starts_at, expires_at, location_text, contact_name, contact_phone, contact_link, image_path, points, published)
    values (v.name, v.description, v_category, v.starts_at, v.expires_at, v.location_text, v.contact_name, v.contact_phone, v.contact_link, v.image_path, v_points, true)
    returning id into v_event;
    update public.event_submissions set status = 'approved', event_id = v_event, category_id = v_category, points = v_points, reviewed_at = now() where id = p_id;
    insert into public.notifications (user_id, title, body, link)
    values (v.user_id, 'Your event is live', left('"' || v.name || '" was approved and is now on Discover.', 400), '/discover');
  else
    update public.event_submissions set status = 'rejected', reject_reason = v_reason, reviewed_at = now() where id = p_id;
    insert into public.notifications (user_id, title, body, link)
    values (v.user_id, 'Your event was not approved',
            left('"' || v.name || '" was not approved.' || case when v_reason = '' then '' else ' Reason: ' || v_reason end, 400), '/my-events');
  end if;
end;
$$;

-- Students may add one picture each time, only under submissions/ (admins already can add anywhere).
drop policy if exists "submission pictures insert" on storage.objects;
create policy "submission pictures insert" on storage.objects for insert to authenticated
  with check (bucket_id = 'event-images' and name ~ '^submissions/[0-9a-fA-F-]{36}\.(webp|jpg)$');

revoke all on function public.submit_event(text, text, integer, timestamptz, timestamptz, text, text, text, text, text) from public, anon;
revoke all on function public.delete_my_event_submission(uuid) from public, anon;
revoke all on function public.admin_review_event(uuid, boolean, text, integer, integer) from public, anon;
grant execute on function public.submit_event(text, text, integer, timestamptz, timestamptz, text, text, text, text, text) to authenticated;
grant execute on function public.delete_my_event_submission(uuid) to authenticated;
grant execute on function public.admin_review_event(uuid, boolean, text, integer, integer) to authenticated;
