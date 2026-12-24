-- Use the fixture-linked standings engine for all league result confirmations.
-- This keeps knockout matches out of the regular-season table and supports archived seasons.
CREATE OR REPLACE FUNCTION public.refresh_league_standings(p_season_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = pg_catalog, public, private
AS $nexus_standings_wrapper$
BEGIN
  PERFORM private.refresh_nexus_league_standings(p_season_id);
END;
$nexus_standings_wrapper$;
