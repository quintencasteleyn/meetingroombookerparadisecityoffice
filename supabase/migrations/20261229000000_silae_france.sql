-- =====================================================================
-- Paradise City Office — the French team's days off come from Silae
--
-- Run this in Supabase → SQL Editor → "New query" → Run
-- (after 20261208000100_festivals_2027.sql). Running it a second time is
-- harmless.
--
-- The French employees' payroll is in Silae (at RFN). Like the Belgian
-- full-time employees with Sodiwe, their days off now come in from Silae
-- every morning (scripts/silae-sync.mjs, README → "Connect Silae"):
--   * The employee list (staff) gets a Silae number (silae_matricule).
--     On the list with a Silae number = French and Austrian team;
--     on the list without one = full-time employee of Paradise City.
--   * Everyone on the list gets their days off from payroll (Sodiwe or
--     Silae) and no longer adds them by hand.
--   * Days off can come from 'silae' too.
--   * app_settings keeps the Silae sync status.
-- The Austrian team and French colleagues who aren't on the list keep
-- adding their own days off, as before.
-- =====================================================================

-- ---------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------

alter table public.staff add column if not exists silae_matricule text;
alter table public.staff drop constraint if exists staff_silae_matricule_length;
alter table public.staff add constraint staff_silae_matricule_length
  check (char_length(silae_matricule) between 1 and 40);
-- Someone's days off come from one payroll only.
alter table public.staff drop constraint if exists staff_one_payroll;
alter table public.staff add constraint staff_one_payroll
  check (sodeco_worker_id is null or silae_matricule is null);
create unique index if not exists staff_silae_matricule_idx
  on public.staff (silae_matricule)
  where silae_matricule is not null;

alter table public.absences drop constraint if exists absences_source_check;
alter table public.absences add constraint absences_source_check
  check (source in ('manual', 'sodeco', 'silae'));

alter table public.app_settings
  add column if not exists silae_last_sync_at timestamptz,
  add column if not exists silae_last_sync_ok boolean,
  add column if not exists silae_last_sync_message text;

-- ---------------------------------------------------------------------
-- The group of someone on the employee list
-- ---------------------------------------------------------------------

-- 'france_austria' with a Silae number, else 'employee'; null when the
-- address isn't on the (active) employee list.
create or replace function public.staff_work_type(p_email text)
returns text
language sql stable security definer set search_path = ''
as $$
  select case when s.silae_matricule is not null then 'france_austria' else 'employee' end
  from public.staff s
  where s.email = lower(btrim(p_email)) and s.active;
$$;

revoke execute on function public.staff_work_type(text) from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- New accounts: someone on the list gets the list's group.
-- Same as 20261208000000_paradies_garten_domain.sql otherwise.
-- ---------------------------------------------------------------------

create or replace function public.handle_new_user()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  allowed_domains constant text[] := array['paradisecity.be', 'touquetmusicbeach.com', 'paradiesgartenfestival.at'];
  admin_email constant text := 'quinten@paradisecity.be';
  v_email text := lower(new.email);
  v_work_type text := new.raw_user_meta_data ->> 'work_type';
  v_list_type text := public.staff_work_type(lower(new.email));
begin
  if not (split_part(v_email, '@', 2) = any (allowed_domains)) then
    raise exception 'Only @paradisecity.be, @touquetmusicbeach.com or @paradiesgartenfestival.at email addresses can create an account.';
  end if;

  if v_work_type is null or v_work_type not in ('employee', 'freelancer', 'france_austria') then
    v_work_type := null;
  end if;
  if v_list_type is not null then
    v_work_type := v_list_type;
  elsif v_work_type = 'employee' then
    v_work_type := null;
  end if;

  insert into public.profiles (id, email, full_name, role, work_type)
  values (
    new.id,
    v_email,
    left(coalesce(nullif(btrim(new.raw_user_meta_data ->> 'full_name'), ''), split_part(v_email, '@', 1)), 100),
    case when v_email = admin_email then 'admin' else 'member' end,
    v_work_type
  );
  return new;
end;
$$;

-- ---------------------------------------------------------------------
-- Group rules: the employee list decides the group of everyone on it.
-- ---------------------------------------------------------------------

create or replace function public.profiles_work_type_rules()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_list_type text;
  -- Edge Functions (service role) act for an admin; auth.uid() is then empty.
  v_by_admin boolean := auth.uid() is null or public.is_admin();
begin
  if new.work_type is not distinct from old.work_type then
    return new;
  end if;

  v_list_type := public.staff_work_type(new.email);
  if v_list_type is not null and new.work_type is distinct from v_list_type then
    if v_by_admin then
      raise exception '% is on the employee list, so the list decides their group (a Silae number = French team, otherwise full-time employee). Change their entry on the list first.', new.full_name;
    end if;
    new.work_type := v_list_type;
    return new;
  end if;

  if not v_by_admin and old.work_type is not null then
    raise exception 'Your status is already set. Ask an admin to change it.';
  end if;
  return new;
end;
$$;

create or replace function public.staff_before_write()
returns trigger
language plpgsql set search_path = ''
as $$
begin
  new.email := lower(btrim(coalesce(new.email, '')));
  new.full_name := btrim(coalesce(new.full_name, ''));
  new.sodeco_worker_id := nullif(btrim(new.sodeco_worker_id), '');
  new.sodeco_employer := nullif(btrim(new.sodeco_employer), '');
  new.silae_matricule := nullif(btrim(new.silae_matricule), '');
  if new.email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    raise exception 'This is not a valid email address: %', new.email;
  end if;
  if new.full_name = '' then
    raise exception 'Please enter a name for %.', new.email;
  end if;
  if new.sodeco_worker_id is not null and new.silae_matricule is not null then
    raise exception '% has both a Sodiwe and a Silae number. Keep only one: Sodiwe for Belgium, Silae for France.', new.full_name;
  end if;
  return new;
end;
$$;

-- Someone put on the employee list gets the list's group and loses the
-- days off added by hand: from now on they come from Sodiwe or Silae.
create or replace function public.staff_after_write()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_type text;
begin
  if new.active then
    v_type := case when new.silae_matricule is not null then 'france_austria' else 'employee' end;
    update public.profiles
    set work_type = v_type
    where email = new.email and work_type is distinct from v_type;
    delete from public.absences where person_email = new.email and source = 'manual';
  end if;
  return null;
end;
$$;

-- ---------------------------------------------------------------------
-- Everyone in the planner: accounts and the employee list together.
-- from_payroll: where their days off come from ('sodiwe', 'silae'), or
-- null when they add their own.
-- ---------------------------------------------------------------------

drop function if exists public.holiday_people();
create function public.holiday_people()
returns table (email text, full_name text, work_type text, has_account boolean, from_payroll text)
language sql stable security definer set search_path = ''
as $$
  select coalesce(p.email, s.email),
         coalesce(p.full_name, s.full_name),
         case
           when s.email is null then p.work_type
           when s.silae_matricule is not null then 'france_austria'
           else 'employee'
         end,
         p.id is not null,
         case
           when s.email is null then null
           when s.silae_matricule is not null then 'silae'
           else 'sodiwe'
         end
  from (select * from public.staff where active) s
  full join (select * from public.profiles where not blocked) p on p.email = s.email
  where public.is_active_member()
  order by 2;
$$;

revoke execute on function public.holiday_people() from public, anon;
grant execute on function public.holiday_people() to authenticated;
