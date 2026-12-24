-- Publicly expose only the city/state/country a player explicitly declares in their profile.
-- Do not expose street addresses, coordinates, contact details, or the player's timezone.
create or replace view public.public_player_residence
with (security_barrier = true)
as
select
  p.id,
  p.residence_city,
  p.residence_state,
  p.residence_country
from public.profiles p
where p.role = 'player';

comment on view public.public_player_residence is
  'Public city-level residence fields explicitly provided by players; excludes precise location and private account data.';

-- Views can inherit permissive default grants in Supabase; explicitly allow read-only access.
revoke all on table public.public_player_residence from public, anon, authenticated;
grant select on table public.public_player_residence to anon, authenticated;
