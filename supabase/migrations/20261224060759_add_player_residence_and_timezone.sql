-- Store a player's declared city of residence and its IANA time zone.
-- Existing profiles remain intact; fields are nullable for backwards compatibility.
alter table public.profiles
  add column if not exists residence_city text,
  add column if not exists residence_state text,
  add column if not exists residence_country text,
  add column if not exists timezone text;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'profiles_residence_city_length_check') then
    alter table public.profiles add constraint profiles_residence_city_length_check
      check (residence_city is null or char_length(residence_city) between 1 and 100);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'profiles_residence_state_length_check') then
    alter table public.profiles add constraint profiles_residence_state_length_check
      check (residence_state is null or char_length(residence_state) between 1 and 100);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'profiles_residence_country_length_check') then
    alter table public.profiles add constraint profiles_residence_country_length_check
      check (residence_country is null or char_length(residence_country) between 1 and 100);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'profiles_timezone_length_check') then
    alter table public.profiles add constraint profiles_timezone_length_check
      check (timezone is null or char_length(timezone) between 1 and 80);
  end if;
end $$;
