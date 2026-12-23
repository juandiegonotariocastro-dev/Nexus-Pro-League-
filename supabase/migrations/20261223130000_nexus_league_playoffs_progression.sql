-- Season-scoped knockout stages for the three official Nexus leagues.
ALTER TABLE public.competition_rounds
  ADD COLUMN IF NOT EXISTS season_id uuid REFERENCES public.seasons(id) ON DELETE CASCADE;

ALTER TABLE public.nexus_league_seasons
  ADD COLUMN IF NOT EXISTS champion_team_id uuid REFERENCES public.teams(id) ON DELETE SET NULL;

UPDATE public.competition_rounds r
SET season_id=c.season_id
FROM public.competitions c
WHERE r.competition_id=c.id AND r.season_id IS NULL AND c.season_id IS NOT NULL;

ALTER TABLE public.competition_rounds
  DROP CONSTRAINT IF EXISTS competition_rounds_competition_id_round_number_key;

CREATE UNIQUE INDEX IF NOT EXISTS competition_rounds_competition_season_round_uidx
  ON public.competition_rounds(competition_id,season_id,round_number)
  WHERE season_id IS NOT NULL;


CREATE OR REPLACE FUNCTION public.nexus_create_league_season(
  p_league_key text,
  p_season_label text,
  p_starts_at timestamptz DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = pg_catalog, public, private
AS $nexus_season$
DECLARE
  v_uid uuid := auth.uid();
  v_comp public.competitions%rowtype;
  v_season_id uuid;
BEGIN
  IF v_uid IS NULL OR NOT private.is_nexus_admin() THEN
    RAISE EXCEPTION 'Solo administración puede crear temporadas oficiales.';
  END IF;
  IF p_league_key NOT IN ('liga_mexicana_nexus','nexus_premier_league','nexus_mundial') THEN
    RAISE EXCEPTION 'Liga oficial no válida.';
  END IF;
  IF length(btrim(coalesce(p_season_label,''))) NOT BETWEEN 3 AND 80 THEN
    RAISE EXCEPTION 'El nombre de temporada debe tener entre 3 y 80 caracteres.';
  END IF;
  SELECT * INTO v_comp FROM public.competitions
  WHERE nexus_league_key=p_league_key FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'No se encontró la liga oficial.'; END IF;

  INSERT INTO public.seasons(name,status)
  VALUES (btrim(p_season_label),'upcoming')
  RETURNING id INTO v_season_id;

  INSERT INTO public.nexus_league_seasons
    (competition_id,season_id,season_label,status,starts_at,created_by)
  VALUES
    (v_comp.id,v_season_id,btrim(p_season_label),'registration',p_starts_at,v_uid);

  UPDATE public.competitions
  SET season_id=v_season_id,status='registration',start_date=p_starts_at,
      champion_team_id=NULL,finished_at=NULL
  WHERE id=v_comp.id;

  RETURN v_season_id;
END;
$nexus_season$;

REVOKE ALL ON FUNCTION public.nexus_create_league_season(text,text,timestamptz) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.nexus_create_league_season(text,text,timestamptz) TO authenticated;

CREATE OR REPLACE FUNCTION private.nexus_league_playoff_progress_trigger()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, private
AS $$
DECLARE
  v_comp public.competitions%rowtype;
  v_round public.competition_rounds%rowtype;
  v_top uuid[];
  v_count integer;
  v_round_id uuid;
  v_winners uuid[];
  v_winner uuid;
BEGIN
  IF NEW.status IS DISTINCT FROM 'finished'
     OR (TG_OP='UPDATE' AND OLD.status='finished'
         AND OLD.winner_team_id IS NOT DISTINCT FROM NEW.winner_team_id) THEN
    RETURN NEW;
  END IF;
  IF NEW.competition_id IS NULL OR NEW.season_id IS NULL THEN RETURN NEW; END IF;

  SELECT c.* INTO v_comp
  FROM public.competitions c
  WHERE c.id=NEW.competition_id
    AND c.nexus_league_key IS NOT NULL;
  IF NOT FOUND THEN RETURN NEW; END IF;

  IF NEW.competition_round_id IS NULL THEN
    -- Start the default top-four single-match playoff only after every regular fixture is confirmed.
    IF EXISTS (
      SELECT 1 FROM public.matches m
      WHERE m.competition_id=v_comp.id
        AND m.season_id=NEW.season_id
        AND m.competition_round_id IS NULL
        AND m.status IS DISTINCT FROM 'finished'
    ) THEN RETURN NEW; END IF;

    IF EXISTS (
      SELECT 1 FROM public.competition_rounds r
      WHERE r.competition_id=v_comp.id
        AND r.season_id=NEW.season_id
        AND r.round_stage='knockout'
    ) THEN RETURN NEW; END IF;

    SELECT array_agg(x.team_id ORDER BY x.position)
    INTO v_top
    FROM (
      SELECT team_id,position
      FROM public.league_standings
      WHERE season_id=NEW.season_id
      ORDER BY position ASC NULLS LAST,points DESC,goal_difference DESC,goals_for DESC,team_id
      LIMIT 4
    ) x;

    v_count:=coalesce(cardinality(v_top),0);
    IF v_count=0 THEN RETURN NEW; END IF;

    IF v_count<4 THEN
      v_winner:=v_top[1];
      UPDATE public.competitions
      SET champion_team_id=v_winner,status='finished',finished_at=now()
      WHERE id=v_comp.id AND season_id=NEW.season_id;
      UPDATE public.nexus_league_seasons SET status='finished',champion_team_id=v_winner
      WHERE competition_id=v_comp.id AND season_id=NEW.season_id;
      UPDATE public.seasons SET status='finished' WHERE id=NEW.season_id;
      RETURN NEW;
    END IF;

    INSERT INTO public.competition_rounds
      (competition_id,season_id,round_number,round_name,status,round_stage)
    VALUES (v_comp.id,NEW.season_id,1,'Semifinales','pending','knockout')
    RETURNING id INTO v_round_id;

    INSERT INTO public.matches
      (season_id,competition_id,competition_round_id,match_number,home_team_id,away_team_id,status)
    VALUES
      (NEW.season_id,v_comp.id,v_round_id,1,v_top[1],v_top[4],'scheduled'),
      (NEW.season_id,v_comp.id,v_round_id,2,v_top[2],v_top[3],'scheduled');
    RETURN NEW;
  END IF;

  SELECT * INTO v_round
  FROM public.competition_rounds
  WHERE id=NEW.competition_round_id
    AND competition_id=v_comp.id
    AND season_id=NEW.season_id
    AND round_stage='knockout';
  IF NOT FOUND THEN RETURN NEW; END IF;

  IF EXISTS (
    SELECT 1 FROM public.matches m
    WHERE m.competition_round_id=v_round.id
      AND (m.status IS DISTINCT FROM 'finished' OR m.winner_team_id IS NULL)
  ) THEN RETURN NEW; END IF;

  UPDATE public.competition_rounds SET status='finished' WHERE id=v_round.id;
  SELECT array_agg(m.winner_team_id ORDER BY m.match_number)
  INTO v_winners
  FROM public.matches m
  WHERE m.competition_round_id=v_round.id;

  IF v_round.round_name='Semifinales' AND cardinality(v_winners)=2 THEN
    IF EXISTS (
      SELECT 1 FROM public.competition_rounds r
      WHERE r.competition_id=v_comp.id AND r.season_id=NEW.season_id
        AND r.round_stage='knockout' AND r.round_name='Final'
    ) THEN RETURN NEW; END IF;

    INSERT INTO public.competition_rounds
      (competition_id,season_id,round_number,round_name,status,round_stage)
    VALUES (v_comp.id,NEW.season_id,2,'Final','pending','knockout')
    RETURNING id INTO v_round_id;

    INSERT INTO public.matches
      (season_id,competition_id,competition_round_id,match_number,home_team_id,away_team_id,status)
    VALUES
      (NEW.season_id,v_comp.id,v_round_id,1,v_winners[1],v_winners[2],'scheduled');
  ELSIF v_round.round_name='Final' AND cardinality(v_winners)=1 THEN
    v_winner:=v_winners[1];
    UPDATE public.competitions
    SET champion_team_id=v_winner,status='finished',finished_at=now()
    WHERE id=v_comp.id AND season_id=NEW.season_id;
    UPDATE public.nexus_league_seasons SET status='finished',champion_team_id=v_winner
    WHERE competition_id=v_comp.id AND season_id=NEW.season_id;
    UPDATE public.seasons SET status='finished' WHERE id=NEW.season_id;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS zz_nexus_league_playoff_progress ON public.matches;
CREATE TRIGGER zz_nexus_league_playoff_progress
AFTER UPDATE OF status,winner_team_id ON public.matches
FOR EACH ROW
EXECUTE FUNCTION private.nexus_league_playoff_progress_trigger();

REVOKE ALL ON FUNCTION private.nexus_league_playoff_progress_trigger() FROM PUBLIC,anon,authenticated;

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
AS $$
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
  IF (p_winner_team_id=v_match.home_team_id AND p_home_penalties<=p_away_penalties)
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
$$;

REVOKE ALL ON FUNCTION public.nexus_resolve_league_playoff_draw(uuid,integer,integer,uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.nexus_resolve_league_playoff_draw(uuid,integer,integer,uuid) TO authenticated;
