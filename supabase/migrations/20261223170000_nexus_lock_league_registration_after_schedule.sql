-- Lock official league registrations and fixture generation after the season leaves registration.
CREATE OR REPLACE FUNCTION public.nexus_set_league_entry_status(
  p_entry_id uuid,
  p_status text
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = pg_catalog, public, private
AS $nexus_entry_lock$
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
  IF p_status='confirmed' AND NOT EXISTS (
    SELECT 1 FROM public.teams t
    WHERE t.id=v_team_id AND t.approval_status='approved'
  ) THEN
    RAISE EXCEPTION 'El equipo debe estar aprobado por NEXUS antes de confirmar su inscripción.';
  END IF;

  UPDATE public.competition_entries SET status=p_status WHERE id=p_entry_id;
  RETURN true;
END;
$nexus_entry_lock$;

REVOKE ALL ON FUNCTION public.nexus_set_league_entry_status(uuid,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.nexus_set_league_entry_status(uuid,text) TO authenticated;

CREATE OR REPLACE FUNCTION public.nexus_generate_league_fixtures(p_season_id uuid)
RETURNS integer
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = pg_catalog, public, private
AS $nexus_fixture_lock$
DECLARE
  v_uid uuid:=auth.uid();
  v_comp public.competitions%rowtype;
  v_teams uuid[];
  v_n integer;
  v_round integer;
  v_leg integer;
  v_i integer;
  v_home uuid;
  v_away uuid;
  v_match_id uuid;
  v_count integer:=0;
BEGIN
  IF v_uid IS NULL OR NOT private.is_nexus_admin() THEN
    RAISE EXCEPTION 'Solo administración puede generar el calendario.';
  END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended(p_season_id::text,9842));

  SELECT c.* INTO v_comp
  FROM public.competitions c
  JOIN public.nexus_league_seasons ls
    ON ls.competition_id=c.id AND ls.season_id=p_season_id
  WHERE c.nexus_league_key IS NOT NULL AND ls.status='registration'
  FOR UPDATE OF c;
  IF NOT FOUND THEN RAISE EXCEPTION 'La temporada no está abierta para generar calendario.'; END IF;

  IF EXISTS (SELECT 1 FROM public.league_fixtures WHERE season_id=p_season_id) THEN
    RAISE EXCEPTION 'Esta temporada ya tiene calendario. No se duplicará ni sobrescribirá.';
  END IF;

  SELECT array_agg(e.team_id ORDER BY t.name,e.team_id)
  INTO v_teams
  FROM public.competition_entries e
  JOIN public.teams t ON t.id=e.team_id
  WHERE e.competition_id=v_comp.id
    AND e.season_id=p_season_id
    AND e.status='confirmed'
    AND t.approval_status='approved';

  v_n:=coalesce(cardinality(v_teams),0);
  IF v_n<2 THEN
    RAISE EXCEPTION 'Se necesitan al menos dos equipos confirmados para generar el calendario.';
  END IF;

  IF v_n%2=1 THEN
    v_teams:=array_append(v_teams,NULL::uuid);
    v_n:=v_n+1;
  END IF;

  FOR v_leg IN 1..2 LOOP
    FOR v_round IN 1..(v_n-1) LOOP
      FOR v_i IN 1..(v_n/2) LOOP
        v_home:=v_teams[v_i];
        v_away:=v_teams[v_n-v_i+1];
        IF v_home IS NOT NULL AND v_away IS NOT NULL THEN
          IF v_leg=2 THEN
            INSERT INTO public.matches
              (season_id,home_team_id,away_team_id,status,competition_id)
            VALUES (p_season_id,v_away,v_home,'scheduled',v_comp.id)
            RETURNING id INTO v_match_id;
            INSERT INTO public.league_fixtures
              (season_id,home_team_id,away_team_id,leg,round_number,match_id,status)
            VALUES (p_season_id,v_away,v_home,2,(v_n-1)+v_round,v_match_id,'pending');
          ELSE
            INSERT INTO public.matches
              (season_id,home_team_id,away_team_id,status,competition_id)
            VALUES (p_season_id,v_home,v_away,'scheduled',v_comp.id)
            RETURNING id INTO v_match_id;
            INSERT INTO public.league_fixtures
              (season_id,home_team_id,away_team_id,leg,round_number,match_id,status)
            VALUES (p_season_id,v_home,v_away,1,v_round,v_match_id,'pending');
          END IF;
          v_count:=v_count+1;
        END IF;
      END LOOP;
      v_teams:=ARRAY[v_teams[1],v_teams[v_n]] || v_teams[2:v_n-1];
    END LOOP;
  END LOOP;

  INSERT INTO public.league_standings
    (season_id,team_id,played,won,drawn,lost,goals_for,goals_against,goal_difference,points)
  SELECT p_season_id,e.team_id,0,0,0,0,0,0,0,0
  FROM public.competition_entries e
  JOIN public.teams t ON t.id=e.team_id
  WHERE e.competition_id=v_comp.id
    AND e.season_id=p_season_id
    AND e.status='confirmed'
    AND t.approval_status='approved'
  ON CONFLICT (season_id,team_id) DO NOTHING;

  UPDATE public.nexus_league_seasons SET status='active'
  WHERE season_id=p_season_id AND competition_id=v_comp.id;
  UPDATE public.competitions SET status='active'
  WHERE id=v_comp.id AND season_id=p_season_id;

  RETURN v_count;
END;
$nexus_fixture_lock$;

REVOKE ALL ON FUNCTION public.nexus_generate_league_fixtures(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.nexus_generate_league_fixtures(uuid) TO authenticated;
