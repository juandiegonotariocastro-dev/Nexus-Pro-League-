-- Keep the public view invoker-secured while reading only a deliberately narrow result
-- through a private SECURITY DEFINER helper. No direct SELECT on profiles is granted.
drop view if exists public.public_player_residence;
drop policy if exists profiles_public_player_residence_select on public.profiles;
revoke all privileges on table public.profiles from anon;
revoke select (id, residence_city, residence_state, residence_country) on public.profiles from anon;

create or replace function private.get_public_player_residence()
returns table (
  id uuid,
  residence_city text,
  residence_state text,
  residence_country text
)
language sql
stable
security definer
set search_path = 'pg_catalog', 'public'
as $function$
  select p.id, p.residence_city, p.residence_state, p.residence_country
  from public.profiles p
  where p.role = 'player'
$function$;

revoke all on function private.get_public_player_residence() from public, anon, authenticated;
grant usage on schema private to anon, authenticated;
grant execute on function private.get_public_player_residence() to anon, authenticated;

create view public.public_player_residence
with (security_invoker = true, security_barrier = true)
as
select * from private.get_public_player_residence();

comment on view public.public_player_residence is
  'Public city-level residence fields; reads only explicitly declared city/state/country through a restricted private helper.';
grant select on public.public_player_residence to anon, authenticated;
