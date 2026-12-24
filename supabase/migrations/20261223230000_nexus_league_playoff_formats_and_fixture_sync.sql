-- Keep league fixture state synchronized with its match and support playoffs
-- for seasons with two, three, or four-plus approved teams.
CREATE OR REPLACE FUNCTION private.nexus_league_playoff_progress_trigger()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, private
AS $nexus_playoff_progress$
DECLARE
  v_comp public.competitions%rowtype;
  v_round public.competition_rounds%rowtype;
  v_top uuid[];
  v_winners uuid[];
  v_finalists uuid[];
  v_count integer;
  v_round_id uuid;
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
  WHERE c.id=NEW.competition_id AND c.nexus_league_key IS NOT NULL;
  IF NOT FOUND THEN RETURN NEW; END IF;

  IF NEW.competition_round_id IS NULL THEN
    IF EXISTS (
      SELECT 1 FROM public.matches m
      WHERE m.competition_id=v_comp.id AND m.season_id=NEW.season_id
        AND m.competition_round_id IS NULL
        AND m.status IS DISTINCT FROM 'finished'
    ) THEN RETURN NEW; END IF;

    IF EXISTS (
      SELECT 1 FROM public.competition_rounds r
      WHERE r.competition_id=v_comp.id AND r.season_id=NEW.season_id
        AND r.round_stage='knockout'
    ) THEN RETURN NEW; END IF;

    SELECT array_agg(x.team_id ORDER BY x.position NULLS LAST,x.points DESC,
                     x.goal_difference DESC,x.goals_for DESC,x.team_id)
    INTO v_top
    FROM (
      SELECT team_id,position,points,goal_difference,goals_for
      FROM public.league_standings
      WHERE season_id=NEW.season_id
      ORDER BY position ASC NULLS LAST,points DESC,goal_difference DESC,
               goals_for DESC,team_id
      LIMIT 4
    ) x;

    v_count:=coalesce(cardinality(v_top),0);
    IF v_count<2 THEN RETURN NEW; END IF;

    IF v_count=2 THEN
      INSERT INTO public.competition_rounds
        (competition_id,season_id,round_number,round_name,status,round_stage)
      VALUES (v_comp.id,NEW.season_id,2,'Final','pending','knockout')
      RETURNING id INTO v_round_id;

      INSERT INTO public.matches
        (season_id,competition_id,competition_round_id,match_number,
         home_team_id,away_team_id,status)
      VALUES (NEW.season_id,v_comp.id,v_round_id,1,v_top[1],v_top[2],'scheduled');
      RETURN NEW;
    END IF;

    INSERT INTO public.competition_rounds
      (competition_id,season_id,round_number,round_name,status,round_stage)
    VALUES (v_comp.id,NEW.season_id,1,'Semifinales','pending','knockout')
    RETURNING id INTO v_round_id;

    IF v_count=3 THEN
      -- First place receives a bye; second and third contest the single semifinal.
      INSERT INTO public.matches
        (season_id,competition_id,competition_round_id,match_number,
         home_team_id,away_team_id,status)
      VALUES (NEW.season_id,v_comp.id,v_round_id,1,v_top[2],v_top[3],'scheduled');
    ELSE
      INSERT INTO public.matches
        (season_id,competition_id,competition_round_id,match_number,
         home_team_id,away_team_id,status)
      VALUES
        (NEW.season_id,v_comp.id,v_round_id,1,v_top[1],v_top[4],'scheduled'),
        (NEW.season_id,v_comp.id,v_round_id,2,v_top[2],v_top[3],'scheduled');
    END IF;
    RETURN NEW;
  END IF;

  SELECT * INTO v_round
  FROM public.competition_rounds
  WHERE id=NEW.competition_round_id AND competition_id=v_comp.id
    AND season_id=NEW.season_id AND round_stage='knockout';
  IF NOT FOUND THEN RETURN NEW; END IF;

  IF EXISTS (
    SELECT 1 FROM public.matches m
    WHERE m.competition_round_id=v_round.id
      AND (m.status IS DISTINCT FROM 'finished' OR m.winner_team_id IS NULL)
  ) THEN RETURN NEW; END IF;

  UPDATE public.competition_rounds SET status='finished' WHERE id=v_round.id;
  SELECT array_agg(m.winner_team_id ORDER BY m.match_number)
  INTO v_winners
  FROM public.matches m WHERE m.competition_round_id=v_round.id;

  IF v_round.round_name='Semifinales' AND cardinality(v_winners) IN (1,2) THEN
    IF cardinality(v_winners)=1 THEN
      SELECT team_id INTO v_winner
      FROM public.league_standings
      WHERE season_id=NEW.season_id AND position=1
      ORDER BY points DESC,goal_difference DESC,goals_for DESC,team_id
      LIMIT 1;
      IF v_winner IS NULL OR v_winner=v_winners[1] THEN RETURN NEW; END IF;
      v_finalists:=ARRAY[v_winner,v_winners[1]];
    ELSE
      v_finalists:=v_winners;
    END IF;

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
      (season_id,competition_id,competition_round_id,match_number,
       home_team_id,away_team_id,status)
    VALUES (NEW.season_id,v_comp.id,v_round_id,1,
            v_finalists[1],v_finalists[2],'scheduled');

  ELSIF v_round.round_name='Final' AND cardinality(v_winners)=1 THEN
    v_winner:=v_winners[1];
    UPDATE public.competitions
    SET champion_team_id=v_winner,status='finished',finished_at=now()
    WHERE id=v_comp.id AND season_id=NEW.season_id;
    UPDATE public.nexus_league_seasons
    SET status='finished',champion_team_id=v_winner
    WHERE competition_id=v_comp.id AND season_id=NEW.season_id;
    UPDATE public.seasons SET status='finished' WHERE id=NEW.season_id;
  END IF;

  RETURN NEW;
END;
$nexus_playoff_progress$;

CREATE OR REPLACE FUNCTION private.nexus_sync_league_fixture_status()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, private
AS $nexus_fixture_status$
BEGIN
  UPDATE public.league_fixtures
  SET status=CASE
    WHEN NEW.status='finished' THEN 'finished'
    WHEN NEW.status='scheduled' THEN 'scheduled'
    ELSE 'pending'
  END
  WHERE match_id=NEW.id;
  RETURN NEW;
END;
$nexus_fixture_status$;

DROP TRIGGER IF EXISTS nexus_sync_league_fixture_status ON public.matches;
CREATE TRIGGER nexus_sync_league_fixture_status
AFTER INSERT OR UPDATE OF status ON public.matches
FOR EACH ROW EXECUTE FUNCTION private.nexus_sync_league_fixture_status();
