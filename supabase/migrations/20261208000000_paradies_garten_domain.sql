-- =====================================================================
-- Paradise City Office — @paradiesgartenfestival.at can sign up too
--
-- Run this in Supabase → SQL Editor → "New query" → Run
-- (after 20261204000000_special_days.sql). Running it a second time is
-- harmless.
--
-- Same sign-up rules as 20261117000000_three_groups.sql, with a third
-- email domain.
-- =====================================================================

create or replace function public.handle_new_user()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  allowed_domains constant text[] := array['paradisecity.be', 'touquetmusicbeach.com', 'paradiesgartenfestival.at'];
  admin_email constant text := 'quinten@paradisecity.be';
  v_email text := lower(new.email);
  v_work_type text := new.raw_user_meta_data ->> 'work_type';
begin
  if not (split_part(v_email, '@', 2) = any (allowed_domains)) then
    raise exception 'Only @paradisecity.be, @touquetmusicbeach.com or @paradiesgartenfestival.at email addresses can create an account.';
  end if;

  if v_work_type is null or v_work_type not in ('employee', 'freelancer', 'france_austria') then
    v_work_type := null;
  end if;
  if exists (select 1 from public.staff s where s.email = v_email and s.active) then
    v_work_type := 'employee';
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
