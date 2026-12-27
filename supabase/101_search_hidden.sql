-- 101: "Hide me from people search". Run after 100.
alter table public.profiles add column if not exists search_hidden boolean not null default false;

create or replace function public.my_search_hidden() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select search_hidden from public.profiles where id = auth.uid()), false)
$$;

create or replace function public.set_search_hidden(p_hidden boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  update public.profiles set search_hidden = coalesce(p_hidden, false) where id = auth.uid();
end $$;

revoke all on function public.my_search_hidden(), public.set_search_hidden(boolean) from public, anon;
grant execute on function public.my_search_hidden(), public.set_search_hidden(boolean) to authenticated;
notify pgrst, 'reload schema';

-- Event Creators skip the approval queue (they earned the team's trust). Same checks as before for everyone.
create or replace function public.submit_event(
  p_name text, p_description text, p_category_id integer, p_starts_at timestamptz, p_expires_at timestamptz,
  p_location text, p_contact_name text, p_contact_phone text, p_contact_link text, p_image_path text
) returns uuid
language plpgsql security definer set search_path = public
as $$
declare v_id uuid; v_event uuid; v_trusted boolean;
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
  -- Event Creators (badge) are trusted: their event goes live at once. Admins can still remove it.
  select exists (select 1 from public.earned_badges where user_id = auth.uid() and slug = 'event-creator') into v_trusted;
  if v_trusted then
    insert into public.events (name, description, category_id, starts_at, expires_at, location_text, contact_name, contact_phone, contact_link, image_path, points, published)
    values (btrim(p_name), btrim(p_description), p_category_id, p_starts_at, p_expires_at, btrim(p_location), btrim(coalesce(p_contact_name, '')), btrim(coalesce(p_contact_phone, '')), btrim(coalesce(p_contact_link, '')), p_image_path, 0, true)
    returning id into v_event;
    update public.event_submissions set status = 'approved', event_id = v_event, points = 0, reviewed_at = now() where id = v_id;
    insert into public.notifications (user_id, title, body, link)
    values (auth.uid(), 'Your event is live', left('"' || btrim(p_name) || '" is now on Discover.', 400), '/discover');
  end if;
  return v_id;
end;
$$;
notify pgrst, 'reload schema';
