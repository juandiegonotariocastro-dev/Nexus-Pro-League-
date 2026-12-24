-- Match the playoff penalty RPC to the database's 0–30 penalty constraints.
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
AS $nexus_penalty_range$
DECLARE
  v_uid uuid:=auth.uid();
  v_match public.matches%rowtype;
BEGIN
  IF v_uid IS NULL OR NOT private.is_nexus_admin() THEN
    RAISE EXCEPTION 'Solo administración puede resolver un empate de eliminatoria.';
  END IF;
  SELECT * INTO v_match FROM public.matches WHERE id=p_match_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Partido no encontrado.'; END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.competitions c
    WHERE c.id=v_match.competition_id AND c.nexus_league_key IS NOT NULL
  ) OR v_match.competition_round_id IS NULL
     OR v_match.status<>'finished'
     OR v_match.home_goals IS DISTINCT FROM v_match.away_goals THEN
    RAISE EXCEPTION 'Solo se pueden resolver empates confirmados de una eliminatoria oficial.';
  END IF;
  IF p_home_penalties IS NULL OR p_away_penalties IS NULL
     OR p_home_penalties<0 OR p_away_penalties<0
     OR p_home_penalties>30 OR p_away_penalties>30
     OR p_home_penalties=p_away_penalties THEN
    RAISE EXCEPTION 'El marcador de penales debe tener un ganador entre 0 y 30.';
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
$nexus_penalty_range$;

REVOKE ALL ON FUNCTION public.nexus_resolve_league_playoff_draw(uuid,integer,integer,uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.nexus_resolve_league_playoff_draw(uuid,integer,integer,uuid) TO authenticated;
