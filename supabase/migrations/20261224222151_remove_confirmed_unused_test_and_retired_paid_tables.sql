-- Retire confirmed test artifacts and tables from the removed paid-membership model.
-- These objects were empty, had no current frontend references, and no database
-- function bodies referenced them. No player, team, match, league, card, or reward
-- records were deleted.
DROP FUNCTION IF EXISTS public.test_nexus();
DROP FUNCTION IF EXISTS public.test_nexus_plpgsql();
DROP TABLE IF EXISTS public.nexus_test;
DROP TABLE IF EXISTS public.nexus_app_state;
DROP TABLE IF EXISTS public.player_memberships;
DROP TABLE IF EXISTS public.team_extra_slots;
