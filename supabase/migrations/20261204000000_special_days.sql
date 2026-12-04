-- =====================================================================
-- Paradise City Office — special days
--
-- Run this in Supabase → SQL Editor → "New query" → Run
-- (after 20261117000000_three_groups.sql). Running it a second time is
-- harmless.
--
-- Admins mark company days or periods in the holiday planner, such as
-- the festival days or the group ski trip. Everyone sees them in the
-- calendar and in the weekly email. They don't change how days off are
-- counted.
-- =====================================================================

create table if not exists public.special_days (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  start_date date not null,
  end_date date not null,
  -- A short line shown with the name, e.g. "Everyone works on site".
  note text,
  created_by uuid default auth.uid() references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  constraint special_days_name_length check (char_length(btrim(name)) between 1 and 60),
  constraint special_days_note_length check (note is null or char_length(note) <= 200),
  constraint special_days_date_order check (end_date >= start_date),
  constraint special_days_at_most_3_months check (end_date - start_date <= 92)
);

create index if not exists special_days_dates_idx on public.special_days (start_date, end_date);

alter table public.special_days enable row level security;

-- Everyone signed in sees them; only admins add, change and remove them.
revoke all on public.special_days from anon, authenticated;
grant select, delete on public.special_days to authenticated;
grant insert (name, start_date, end_date, note) on public.special_days to authenticated;
grant update (name, start_date, end_date, note) on public.special_days to authenticated;

drop policy if exists "Members can see special days" on public.special_days;
create policy "Members can see special days" on public.special_days
  for select to authenticated
  using (public.is_active_member());

drop policy if exists "Admins manage special days" on public.special_days;
create policy "Admins manage special days" on public.special_days
  for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());
