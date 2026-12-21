-- =====================================================================
-- Paradise City Office — colours, the same for everyone
--
-- Run this in Supabase → SQL Editor → "New query" → Run
-- (after 20261221000000_recurring_days_off.sql). Running it a second time
-- is harmless.
--
-- Admins choose the app's colours in Settings: the background and the
-- buttons, and in the holiday planner each group, recurring days off,
-- special days, public holidays and busy days. (Colleagues no longer pick
-- their own colours.)
-- They're stored once, in app_settings, so every colleague sees the same
-- colours, and open pages update straight away.
-- =====================================================================

-- Colour name → '#rrggbb'. Empty = the standard colours.
alter table public.app_settings
  add column if not exists planner_colors jsonb not null default '{}'::jsonb;

-- Only known names and real colours.
create or replace function public.app_settings_check_colors()
returns trigger
language plpgsql set search_path = ''
as $$
declare
  v_key text;
  v_value jsonb;
begin
  if jsonb_typeof(new.planner_colors) <> 'object' then
    raise exception 'The planner colours are not valid.';
  end if;
  for v_key, v_value in select * from jsonb_each(new.planner_colors) loop
    if v_key not in ('background', 'primary', 'employee', 'freelancer', 'team', 'recurring', 'special', 'holiday', 'busy') then
      raise exception 'Unknown planner colour: %', v_key;
    end if;
    if jsonb_typeof(v_value) <> 'string' or (v_value #>> '{}') !~ '^#[0-9a-fA-F]{6}$' then
      raise exception 'Not a valid colour for %: use the form #1a2b3c.', v_key;
    end if;
  end loop;
  return new;
end;
$$;

drop trigger if exists app_settings_check_colors on public.app_settings;
create trigger app_settings_check_colors
  before update on public.app_settings
  for each row execute function public.app_settings_check_colors();

-- Admins change them (the existing rule "Admins change the settings" applies).
grant update (planner_colors) on public.app_settings to authenticated;

-- Live updates: everyone's open planner changes colour when an admin saves.
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'app_settings'
  ) then
    alter publication supabase_realtime add table public.app_settings;
  end if;
end;
$$;
