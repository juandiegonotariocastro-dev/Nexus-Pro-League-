-- Keep player residence private; expose it only through authenticated owner/admin RPCs.
create table if not exists private.player_residence_settings (
  player_id uuid primary key,
  residence_city text,
  residence_state text,
  residence_country text,
  timezone text,
  updated_at timestamptz not null default now(),
  constraint player_residence_city_length check (residence_city is null or char_length(residence_city) between 1 and 100),
  constraint player_residence_state_length check (residence_state is null or char_length(residence_state) between 1 and 100),
  constraint player_residence_country_length check (residence_country is null or char_length(residence_country) between 1 and 100),
  constraint player_residence_timezone_length check (timezone is null or char_length(timezone) between 1 and 80)
);
revoke all on table private.player_residence_settings from public, anon, authenticated;

insert into private.player_residence_settings(player_id,residence_city,residence_state,residence_country,timezone)
select id,residence_city,residence_state,residence_country,timezone
from public.profiles
where residence_city is not null or residence_state is not null or residence_country is not null or timezone is not null
on conflict(player_id) do update set
 residence_city=excluded.residence_city,residence_state=excluded.residence_state,
 residence_country=excluded.residence_country,timezone=excluded.timezone,updated_at=now();

drop view if exists public.public_player_residence;
drop function if exists private.get_public_player_residence();

create or replace function public.get_player_residence(p_player_id uuid default auth.uid())
returns table(residence_city text,residence_state text,residence_country text,timezone text)
language plpgsql stable security definer
set search_path = pg_catalog, public, private, auth
as $$
declare v_uid uuid := auth.uid(); v_role text;
begin
 if v_uid is null then raise exception 'Authentication required' using errcode='42501'; end if;
 select role into v_role from public.profiles where id=v_uid;
 if v_uid <> p_player_id and coalesce(v_role,'') <> 'admin' then
   raise exception 'Not authorized to view this residence' using errcode='42501';
 end if;
 return query select r.residence_city,r.residence_state,r.residence_country,r.timezone
 from private.player_residence_settings r where r.player_id=p_player_id;
end; $$;

create or replace function public.set_player_residence(
 p_residence_city text,p_residence_state text,p_residence_country text,p_timezone text
) returns void
language plpgsql security definer
set search_path = pg_catalog, public, private, auth
as $$
declare v_uid uuid := auth.uid();
begin
 if v_uid is null then raise exception 'Authentication required' using errcode='42501'; end if;
 if nullif(btrim(p_residence_city),'') is null or nullif(btrim(p_residence_state),'') is null
   or nullif(btrim(p_residence_country),'') is null or nullif(btrim(p_timezone),'') is null then
   raise exception 'Complete city, state, country and timezone';
 end if;
 insert into private.player_residence_settings(player_id,residence_city,residence_state,residence_country,timezone,updated_at)
 values(v_uid,btrim(p_residence_city),btrim(p_residence_state),btrim(p_residence_country),btrim(p_timezone),now())
 on conflict(player_id) do update set residence_city=excluded.residence_city,
 residence_state=excluded.residence_state,residence_country=excluded.residence_country,
 timezone=excluded.timezone,updated_at=now();
end; $$;

revoke all on function public.get_player_residence(uuid) from public, anon;
revoke all on function public.set_player_residence(text,text,text,text) from public, anon;
grant execute on function public.get_player_residence(uuid) to authenticated;
grant execute on function public.set_player_residence(text,text,text,text) to authenticated;

-- Capture residence supplied during email-confirmation signup without storing it on profiles.
create or replace function private.capture_signup_residence()
returns trigger language plpgsql security definer
set search_path = pg_catalog, private
as $$
begin
 insert into private.player_residence_settings(player_id,residence_city,residence_state,residence_country,timezone)
 values(new.id,
  nullif(new.raw_user_meta_data->>'residence_city',''),
  nullif(new.raw_user_meta_data->>'residence_state',''),
  nullif(new.raw_user_meta_data->>'residence_country',''),
  nullif(new.raw_user_meta_data->>'timezone',''))
 on conflict(player_id) do nothing;
 return new;
end; $$;
revoke all on function private.capture_signup_residence() from public, anon, authenticated;
drop trigger if exists capture_signup_residence on auth.users;
create trigger capture_signup_residence after insert on auth.users
for each row execute function private.capture_signup_residence();

-- Remove the duplicated sensitive values from profile rows after preserving them privately.
update public.profiles set residence_city=null,residence_state=null,residence_country=null,timezone=null
where residence_city is not null or residence_state is not null or residence_country is not null or timezone is not null;

create or replace function private.clear_profile_residence_fields()
returns trigger language plpgsql set search_path=pg_catalog
as $$
begin
 new.residence_city := null;
 new.residence_state := null;
 new.residence_country := null;
 new.timezone := null;
 return new;
end; $$;
revoke all on function private.clear_profile_residence_fields() from public, anon, authenticated;
drop trigger if exists zz_clear_profile_residence_fields on public.profiles;
create trigger zz_clear_profile_residence_fields
before insert or update on public.profiles
for each row execute function private.clear_profile_residence_fields();
