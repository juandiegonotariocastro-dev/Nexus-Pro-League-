-- Enforce the 18-player hard cap on every team_members write path.
-- Serializes roster changes by locking affected team rows, including admin inserts.

CREATE OR REPLACE FUNCTION private.nexus_enforce_team_player_cap()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, private
AS $function$
DECLARE
  v_player_count integer;
BEGIN
  IF NEW.membership_role IS DISTINCT FROM 'player' THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'UPDATE' THEN
    PERFORM 1
    FROM public.teams t
    WHERE t.id IN (OLD.team_id, NEW.team_id)
    ORDER BY t.id
    FOR UPDATE;
  ELSE
    PERFORM 1
    FROM public.teams t
    WHERE t.id = NEW.team_id
    FOR UPDATE;
  END IF;

  SELECT count(*)
  INTO v_player_count
  FROM public.team_members tm
  WHERE tm.team_id = NEW.team_id
    AND tm.membership_role = 'player'
    AND tm.id IS DISTINCT FROM NEW.id;

  IF v_player_count >= 18 THEN
    RAISE EXCEPTION 'El equipo ya alcanzó el límite máximo de 18 jugadores.';
  END IF;

  RETURN NEW;
END;
$function$;

REVOKE ALL ON FUNCTION private.nexus_enforce_team_player_cap() FROM PUBLIC, anon, authenticated;

CREATE INDEX IF NOT EXISTS team_members_player_roster_cap_idx
  ON public.team_members(team_id)
  WHERE membership_role = 'player';

DROP TRIGGER IF EXISTS nexus_enforce_team_player_cap ON public.team_members;
CREATE TRIGGER nexus_enforce_team_player_cap
BEFORE INSERT OR UPDATE OF team_id, membership_role
ON public.team_members
FOR EACH ROW
EXECUTE FUNCTION private.nexus_enforce_team_player_cap();
