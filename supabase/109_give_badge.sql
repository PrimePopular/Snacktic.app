-- 109: give an earned badge to another student. You lose it when you give it. Run after 108. Safe to run twice.
-- Event Creator cannot be given (the team has to approve it for each person).
create or replace function public.give_badge(p_recipient text, p_slug text) returns text
language plpgsql security definer set search_path = public
as $$
declare uid uuid := auth.uid(); rid uuid; rname text; rsus boolean; rrole text;
begin
  if uid is null then raise exception 'Sign in first'; end if;
  if p_slug = 'event-creator' then raise exception 'This badge cannot be given away'; end if;
  select id, username, suspended, role into rid, rname, rsus, rrole from public.profiles where lower(username) = lower(trim(p_recipient));
  if rid is null then raise exception 'No student with that username'; end if;
  if rid = uid then raise exception 'You cannot give a badge to yourself'; end if;
  if coalesce(rsus, false) or rrole = 'owner' then raise exception 'You cannot give a badge to that account'; end if;
  perform 1 from public.profiles where id = uid for update;
  if not exists (select 1 from public.earned_badges where user_id = uid and slug = p_slug) then raise exception 'You do not have that badge'; end if;
  if exists (select 1 from public.earned_badges where user_id = rid and slug = p_slug) then raise exception 'They already have that badge'; end if;
  delete from public.earned_badges where user_id = uid and slug = p_slug;
  delete from public.badge_hides where user_id = uid and kind = 'earned' and ref = p_slug;
  insert into public.earned_badges (user_id, slug) values (rid, p_slug);
  return rname;
end $$;
revoke all on function public.give_badge(text, text) from public, anon;
grant execute on function public.give_badge(text, text) to authenticated;
notify pgrst, 'reload schema';
