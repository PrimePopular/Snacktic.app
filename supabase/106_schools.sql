-- 106: schools. Run after 105. Safe to run twice.
--  * A student picks the school they study at (Profile > Settings > Your school). Nobody else can see it.
--  * Each place can belong to one school, or to none ("General Enugu"). Students see the places of their school plus the general ones.
--    A student with no school, and guests, see only the general places and are asked to pick a school.
--  * The owner edits the list of schools in Admin > Places.
create table if not exists public.schools (
  id uuid primary key default gen_random_uuid(),
  name text not null unique check (char_length(name) between 2 and 90),
  active boolean not null default true,
  created_at timestamptz not null default now()
);
alter table public.schools enable row level security;
drop policy if exists "schools read active" on public.schools;
create policy "schools read active" on public.schools for select to anon, authenticated using (active or coalesce(public.is_admin(), false));
revoke insert, update, delete on public.schools from anon, authenticated;

insert into public.schools (name) values
  ('Godfrey Okoye University (GOU)'), ('University of Nigeria, Nsukka (UNN)'), ('Enugu State University of Science and Technology (ESUT)'), ('Institute of Management and Technology (IMT)')
on conflict (name) do nothing;

alter table public.profiles add column if not exists school_id uuid references public.schools (id) on delete set null;
alter table public.places add column if not exists school_id uuid references public.schools (id) on delete set null;

create or replace function public.my_school() returns uuid
language sql stable security definer set search_path = public
as $$ select school_id from public.profiles where id = auth.uid() $$;

-- p_school null = "none".
create or replace function public.set_my_school(p_school uuid) returns void
language plpgsql security definer set search_path = public
as $$
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  if p_school is not null and not exists (select 1 from public.schools where id = p_school and active) then raise exception 'Pick a school from the list'; end if;
  update public.profiles set school_id = p_school where id = auth.uid();
end $$;

-- Owner: add (p_id null) or change a school. A school is never deleted, only switched off, so places keep their link.
create or replace function public.owner_save_school(p_id uuid, p_name text, p_active boolean) returns uuid
language plpgsql security definer set search_path = public
as $$
declare r uuid;
begin
  if not coalesce(public.is_owner(), false) then raise exception 'Owner only'; end if;
  if char_length(btrim(coalesce(p_name, ''))) < 2 then raise exception 'Give the school a name'; end if;
  if p_id is null then insert into public.schools (name, active) values (btrim(p_name), coalesce(p_active, true)) returning id into r;
  else update public.schools set name = btrim(p_name), active = coalesce(p_active, true) where id = p_id returning id into r; end if;
  return r;
end $$;

-- Owner: every school, switched off ones too, with how many students and places.
create or replace function public.owner_schools() returns table (id uuid, name text, active boolean, students bigint, places bigint)
language plpgsql stable security definer set search_path = public
as $$
begin
  if not coalesce(public.is_owner(), false) then raise exception 'Owner only'; end if;
  return query select s.id, s.name, s.active, (select count(*) from public.profiles p where p.school_id = s.id), (select count(*) from public.places l where l.school_id = s.id)
    from public.schools s order by s.name;
end $$;

revoke all on function public.my_school(), public.set_my_school(uuid), public.owner_save_school(uuid, text, boolean), public.owner_schools() from public, anon;
grant execute on function public.my_school(), public.set_my_school(uuid), public.owner_save_school(uuid, text, boolean), public.owner_schools() to authenticated;
notify pgrst, 'reload schema';
