-- Acquire the same season lock before reading the registration row to avoid a late confirmation racing calendar generation.
CREATE OR REPLACE FUNCTION public.nexus_set_league_entry_status(
  p_entry_id uuid,
  p_status text
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = pg_catalog, public, private
AS $nexus_entry_race_guard$
DECLARE
  v_uid uuid:=auth.uid();
  v_team_id uuid;
  v_season_id uuid;
BEGIN
  IF v_uid IS NULL OR NOT private.is_nexus_admin() THEN
    RAISE EXCEPTION 'Solo administración puede confirmar inscripciones.';
  END IF;
  IF p_status NOT IN ('registered','confirmed','withdrawn') THEN
    RAISE EXCEPTION 'Estado de inscripción no válido.';
  END IF;

  SELECT e.season_id INTO v_season_id
  FROM public.competition_entries e
  JOIN public.competitions c ON c.id=e.competition_id
  WHERE e.id=p_entry_id AND c.nexus_league_key IS NOT NULL;
  IF NOT FOUND OR v_season_id IS NULL THEN
    RAISE EXCEPTION 'Inscripción oficial no encontrada.';
  END IF;

  PERFORM pg_advisory_xact_lock(hashtextextended(v_season_id::text,9842));

  SELECT e.team_id INTO v_team_id
  FROM public.competition_entries e
  JOIN public.competitions c ON c.id=e.competition_id
  JOIN public.nexus_league_seasons ls
    ON ls.competition_id=c.id AND ls.season_id=e.season_id
  WHERE e.id=p_entry_id AND c.nexus_league_key IS NOT NULL
    AND ls.status='registration'
  FOR UPDATE OF e;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'La inscripción no existe o la temporada ya cerró registros.';
  END IF;

  IF p_status='confirmed' AND NOT EXISTS (
    SELECT 1 FROM public.teams t
    WHERE t.id=v_team_id AND t.approval_status='approved'
  ) THEN
    RAISE EXCEPTION 'El equipo debe estar aprobado por NEXUS antes de confirmar su inscripción.';
  END IF;

  UPDATE public.competition_entries SET status=p_status WHERE id=p_entry_id;
  RETURN true;
END;
$nexus_entry_race_guard$;

REVOKE ALL ON FUNCTION public.nexus_set_league_entry_status(uuid,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.nexus_set_league_entry_status(uuid,text) TO authenticated;
