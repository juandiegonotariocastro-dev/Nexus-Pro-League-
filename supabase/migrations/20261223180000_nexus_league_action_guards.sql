-- Serialize admin entry decisions with calendar generation and reject empty penalty winners.
CREATE OR REPLACE FUNCTION public.nexus_set_league_entry_status(
  p_entry_id uuid,
  p_status text
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = pg_catalog, public, private
AS $nexus_entry_serial$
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

  SELECT e.team_id,e.season_id INTO v_team_id,v_season_id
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

  PERFORM pg_advisory_xact_lock(hashtextextended(v_season_id::text,9842));

  IF p_status='confirmed' AND NOT EXISTS (
    SELECT 1 FROM public.teams t
    WHERE t.id=v_team_id AND t.approval_status='approved'
  ) THEN
    RAISE EXCEPTION 'El equipo debe estar aprobado por NEXUS antes de confirmar su inscripción.';
  END IF;

  UPDATE public.competition_entries SET status=p_status WHERE id=p_entry_id;
  RETURN true;
END;
$nexus_entry_serial$;

REVOKE ALL ON FUNCTION public.nexus_set_league_entry_status(uuid,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.nexus_set_league_entry_status(uuid,text) TO authenticated;

CREATE OR REPLACE FUNCTION public.nexus_resolve_league_playoff_draw(
  p_match_id uuid,
  p_home_penalties integer,
  p_away_penalties integer,
  p_winner_team_id uuid
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = pg_catalog, public, private
AS $nexus_penalty_guard$
DECLARE
  v_uid uuid:=auth.uid();
  v_match public.matches%rowtype;
  v_is_league boolean;
BEGIN
  IF v_uid IS NULL OR NOT private.is_nexus_admin() THEN
    RAISE EXCEPTION 'Solo administración puede resolver un empate de eliminatoria.';
  END IF;
  SELECT * INTO v_match FROM public.matches WHERE id=p_match_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Partido no encontrado.'; END IF;
  SELECT EXISTS (
    SELECT 1 FROM public.competitions c
    WHERE c.id=v_match.competition_id AND c.nexus_league_key IS NOT NULL
  ) INTO v_is_league;
  IF NOT v_is_league OR v_match.competition_round_id IS NULL
     OR v_match.status<>'finished'
     OR v_match.home_goals IS DISTINCT FROM v_match.away_goals THEN
    RAISE EXCEPTION 'Solo se pueden resolver empates confirmados de una eliminatoria oficial.';
  END IF;
  IF p_home_penalties IS NULL OR p_away_penalties IS NULL
     OR p_home_penalties<0 OR p_away_penalties<0
     OR p_home_penalties=p_away_penalties THEN
    RAISE EXCEPTION 'El marcador de penales debe tener un ganador.';
  END IF;
  IF p_winner_team_id IS NULL
     OR (p_winner_team_id=v_match.home_team_id AND p_home_penalties<=p_away_penalties)
     OR (p_winner_team_id=v_match.away_team_id AND p_away_penalties<=p_home_penalties)
     OR p_winner_team_id NOT IN (v_match.home_team_id,v_match.away_team_id) THEN
    RAISE EXCEPTION 'El equipo ganador debe coincidir con el marcador de penales.';
  END IF;

  UPDATE public.matches
  SET home_penalties=p_home_penalties,
      away_penalties=p_away_penalties,
      winner_team_id=p_winner_team_id
  WHERE id=p_match_id;
  RETURN true;
END;
$nexus_penalty_guard$;

REVOKE ALL ON FUNCTION public.nexus_resolve_league_playoff_draw(uuid,integer,integer,uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.nexus_resolve_league_playoff_draw(uuid,integer,integer,uuid) TO authenticated;
