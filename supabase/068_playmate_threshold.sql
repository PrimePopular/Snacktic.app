-- 068: how many different people (by QR) earn the Playmate badge is now a setting. It starts at 2 so you can test it;
-- when you are happy, set it to 20 with:   update public.app_settings set value = '20' where key = 'playmate_threshold';
-- Safe to run more than once. Run after 067.
insert into public.app_settings (key, value) values ('playmate_threshold', '2') on conflict (key) do nothing;

create or replace function public.duo_check_playmate(p_user uuid) returns void
language plpgsql security definer set search_path = public
as $$
declare t public.badge_types; v_count integer; v_serial integer; v_need integer;
begin
  select * into t from public.badge_types where slug = 'playmate' and active;
  if not found then return; end if;
  if exists (select 1 from public.member_badges where type_id = t.id and user_id = p_user) then return; end if;
  select coalesce(nullif(regexp_replace(value, '\D', '', 'g'), '')::integer, 20) into v_need from public.app_settings where key = 'playmate_threshold';
  v_need := greatest(coalesce(v_need, 20), 1);
  select count(distinct case when host_id = p_user then guest_id else host_id end) into v_count from public.duo_matches
    where joined_via = 'qr' and status in ('playing', 'finished') and (host_id = p_user or guest_id = p_user) and guest_id is not null;
  if v_count < v_need then return; end if;
  select min(s) into v_serial from generate_series(1, coalesce(t.max_supply, (select count(*) + 1 from public.member_badges where type_id = t.id)::integer)) s
    where not exists (select 1 from public.member_badges where type_id = t.id and serial = s);
  if v_serial is null then return; end if;
  insert into public.member_badges (type_id, user_id, serial) values (t.id, p_user, v_serial);
end;
$$;
revoke all on function public.duo_check_playmate(uuid) from public, anon, authenticated;
notify pgrst, 'reload schema';
