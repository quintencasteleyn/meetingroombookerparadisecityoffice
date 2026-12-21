-- =====================================================================
-- Paradise City Office — recurring days off
--
-- Run this in Supabase → SQL Editor → "New query" → Run
-- (after 20261208000100_festivals_2027.sql). Running it a second time is
-- harmless.
--
-- A day off that comes back every week, e.g. someone who works 4 days out
-- of 5 and is off every Wednesday. Everyone can set their own, whatever
-- their group (full-time employees too: this isn't a holiday, so it
-- doesn't come from Sodiwe). Admins can set it for anyone in the planner.
-- The calendar shows these days in grey, next to the holidays.
-- =====================================================================

create table if not exists public.recurring_days_off (
  id uuid primary key default gen_random_uuid(),
  person_email text not null,
  -- 1 = Monday … 5 = Friday.
  weekday smallint not null,
  day_part text not null default 'full',
  -- Optional: from when and until when it applies (both days included).
  starts_on date,
  ends_on date,
  created_by uuid default auth.uid() references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  constraint recurring_days_off_weekday check (weekday between 1 and 5),
  constraint recurring_days_off_day_part check (day_part in ('full', 'am', 'pm')),
  constraint recurring_days_off_date_order check (starts_on is null or ends_on is null or ends_on >= starts_on),
  -- One rule per person and weekday (change it, rather than adding a second one).
  constraint recurring_days_off_one_per_weekday unique (person_email, weekday)
);

create index if not exists recurring_days_off_person_idx on public.recurring_days_off (person_email);

-- Emails are stored the way the rest of the planner stores them.
create or replace function public.recurring_days_off_before_write()
returns trigger
language plpgsql set search_path = ''
as $$
begin
  new.person_email := lower(btrim(new.person_email));
  return new;
end;
$$;

drop trigger if exists recurring_days_off_before_write on public.recurring_days_off;
create trigger recurring_days_off_before_write
  before insert or update on public.recurring_days_off
  for each row execute function public.recurring_days_off_before_write();

alter table public.recurring_days_off enable row level security;

-- Everyone signed in sees them. Colleagues add, change and remove their own;
-- admins anyone's.
revoke all on public.recurring_days_off from anon, authenticated;
grant select, delete on public.recurring_days_off to authenticated;
grant insert (person_email, weekday, day_part, starts_on, ends_on) on public.recurring_days_off to authenticated;
grant update (weekday, day_part, starts_on, ends_on) on public.recurring_days_off to authenticated;

drop policy if exists "Members can see recurring days off" on public.recurring_days_off;
create policy "Members can see recurring days off" on public.recurring_days_off
  for select to authenticated
  using (public.is_active_member());

drop policy if exists "Members manage their own recurring days off, admins anyone's" on public.recurring_days_off;
create policy "Members manage their own recurring days off, admins anyone's" on public.recurring_days_off
  for all to authenticated
  using (public.is_admin() or person_email = public.my_email())
  with check (public.is_admin() or person_email = public.my_email());

-- When a full-time employee claims their entry of the employee list under
-- another email address, their recurring days off move along.
create or replace function public.staff_email_moves_recurring()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if new.email is distinct from old.email then
    update public.recurring_days_off set person_email = new.email
    where person_email = old.email
      and not exists (select 1 from public.recurring_days_off r where r.person_email = new.email);
  end if;
  return null;
end;
$$;

drop trigger if exists staff_email_moves_recurring on public.staff;
create trigger staff_email_moves_recurring
  after update of email on public.staff
  for each row execute function public.staff_email_moves_recurring();

-- A deleted account takes its recurring days off along, unless the person
-- is still on the employee list.
create or replace function public.profiles_after_delete_recurring()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  delete from public.recurring_days_off r
  where r.person_email = old.email
    and not exists (select 1 from public.staff s where s.email = old.email and s.active);
  return null;
end;
$$;

drop trigger if exists profiles_after_delete_recurring on public.profiles;
create trigger profiles_after_delete_recurring
  after delete on public.profiles
  for each row execute function public.profiles_after_delete_recurring();

-- Live updates in the holiday planner.
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'recurring_days_off'
  ) then
    alter publication supabase_realtime add table public.recurring_days_off;
  end if;
end;
$$;
