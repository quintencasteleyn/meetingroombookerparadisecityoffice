-- =====================================================================
-- Paradise City Office — the 2027 festival dates as special days
--
-- Run this in Supabase → SQL Editor → "New query" → Run
-- (after 20261204000000_special_days.sql). Running it a second time is
-- harmless: a festival that's already there with the same first day
-- isn't added again.
--
-- Change or remove them afterwards in Admin → Holidays → Special days.
-- =====================================================================

insert into public.special_days (name, start_date, end_date)
select v.name, v.start_date, v.end_date
from (
  values
    ('Jazz Middelheim',      date '2027-05-15', date '2027-05-17'),
    ('Paradise City France', date '2027-06-11', date '2027-06-13'),
    ('Paradise City',        date '2027-07-02', date '2027-07-04'),
    ('Paradies Garten',      date '2027-07-16', date '2027-07-18'),
    ('Doel Festival',        date '2027-07-23', date '2027-07-24'),
    ('Touquet Music Beach',  date '2027-08-27', date '2027-08-29')
) as v (name, start_date, end_date)
where not exists (
  select 1 from public.special_days s
  where s.name = v.name and s.start_date = v.start_date
);
