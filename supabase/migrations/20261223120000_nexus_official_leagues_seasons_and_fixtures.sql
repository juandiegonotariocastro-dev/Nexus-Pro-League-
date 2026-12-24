-- NEXUS PRO LEAGUE: three official leagues with isolated seasons and schedules.
-- Additive migration: preserves existing competitions, teams, matches and history.

ALTER TABLE public.competitions
  ADD COLUMN IF NOT EXISTS nexus_league_key text;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid='public.competitions'::regclass
      AND conname='competitions_nexus_league_key_check'
  ) THEN
    ALTER TABLE public.competitions
      ADD CONSTRAINT competitions_nexus_league_key_check
      CHECK (nexus_league_key IS NULL OR nexus_league_key IN
        ('liga_mexicana_nexus','nexus_premier_league','nexus_mundial'));
  END IF;
END $$;

CREATE UNIQUE INDEX IF NOT EXISTS competitions_nexus_league_key_uidx
  ON public.competitions(nexus_league_key)
  WHERE nexus_league_key IS NOT NULL;

INSERT INTO public.competitions
  (name,competition_type,game_version,format,group_matches,status,random_draw,
   competition_scope,country_code,platform,registration_mode,min_teams,competition_policy,nexus_league_key)
VALUES
  ('Liga Mexicana Nexus','league','Clubes Pro','league',0,'upcoming',false,
   'national','MX','crossplay','club',2,
   '{"points_for_win":3,"points_for_draw":1,"points_for_loss":0,"double_round_robin":true}'::jsonb,
   'liga_mexicana_nexus'),
  ('Nexus Premier League','league','Clubes Pro','league',0,'upcoming',false,
   'international',NULL,'crossplay','club',2,
   '{"points_for_win":3,"points_for_draw":1,"points_for_loss":0,"double_round_robin":true}'::jsonb,
   'nexus_premier_league'),
  ('Nexus Mundial','league','Clubes Pro','league',0,'upcoming',false,
   'international',NULL,'crossplay','club',2,
   '{"points_for_win":3,"points_for_draw":1,"points_for_loss":0,"double_round_robin":true}'::jsonb,
   'nexus_mundial')
ON CONFLICT (nexus_league_key) WHERE nexus_league_key IS NOT NULL DO NOTHING;

CREATE TABLE IF NOT EXISTS public.nexus_league_seasons (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  competition_id uuid NOT NULL REFERENCES public.competitions(id) ON DELETE CASCADE,
  season_id uuid NOT NULL REFERENCES public.seasons(id) ON DELETE CASCADE,
  season_label text NOT NULL CHECK (length(btrim(season_label)) BETWEEN 3 AND 80),
  status text NOT NULL DEFAULT 'registration'
    CHECK (status IN ('registration','active','finished','cancelled')),
  starts_at timestamptz,
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (competition_id,season_id),
  UNIQUE (season_id)
);

ALTER TABLE public.competition_entries
  ADD COLUMN IF NOT EXISTS season_id uuid REFERENCES public.seasons(id) ON DELETE CASCADE;

UPDATE public.competition_entries e
SET season_id=c.season_id
FROM public.competitions c
WHERE e.competition_id=c.id AND e.season_id IS NULL AND c.season_id IS NOT NULL;

ALTER TABLE public.competition_entries
  DROP CONSTRAINT IF EXISTS competition_entries_unique_team;

CREATE UNIQUE INDEX IF NOT EXISTS competition_entries_league_season_team_uidx
  ON public.competition_entries(competition_id,season_id,team_id)
  WHERE season_id IS NOT NULL;

ALTER TABLE public.nexus_league_seasons ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS nexus_league_seasons_public_read ON public.nexus_league_seasons;
CREATE POLICY nexus_league_seasons_public_read
  ON public.nexus_league_seasons FOR SELECT TO anon,authenticated USING (true);

DROP POLICY IF EXISTS nexus_league_seasons_admin_insert ON public.nexus_league_seasons;
CREATE POLICY nexus_league_seasons_admin_insert
  ON public.nexus_league_seasons FOR INSERT TO authenticated
  WITH CHECK ((SELECT private.is_nexus_admin()));

DROP POLICY IF EXISTS nexus_league_seasons_admin_update ON public.nexus_league_seasons;
CREATE POLICY nexus_league_seasons_admin_update
  ON public.nexus_league_seasons FOR UPDATE TO authenticated
  USING ((SELECT private.is_nexus_admin()))
  WITH CHECK ((SELECT private.is_nexus_admin()));

DROP POLICY IF EXISTS nexus_league_seasons_admin_delete ON public.nexus_league_seasons;
CREATE POLICY nexus_league_seasons_admin_delete
  ON public.nexus_league_seasons FOR DELETE TO authenticated
  USING ((SELECT private.is_nexus_admin()));

GRANT SELECT ON public.nexus_league_seasons TO anon,authenticated;
GRANT INSERT,UPDATE,DELETE ON public.nexus_league_seasons TO authenticated;

DROP POLICY IF EXISTS competition_entries_insert_access ON public.competition_entries;
CREATE POLICY competition_entries_insert_access
  ON public.competition_entries FOR INSERT TO authenticated
  WITH CHECK (
    (SELECT private.is_nexus_admin())
    OR (
      private.is_team_coach(team_id)
      AND status='registered'
      AND season_id IS NOT NULL
      AND EXISTS (
        SELECT 1
        FROM public.competitions c
        JOIN public.nexus_league_seasons ls
          ON ls.competition_id=c.id AND ls.season_id=competition_entries.season_id
        WHERE c.id=competition_entries.competition_id
          AND c.nexus_league_key IS NOT NULL
          AND c.status='registration'
          AND ls.status='registration'
      )
      AND EXISTS (SELECT 1 FROM public.teams t WHERE t.id=competition_entries.team_id AND t.approval_status='approved')
    )
  );

DROP POLICY IF EXISTS competition_entries_update_access ON public.competition_entries;
CREATE POLICY competition_entries_update_access
  ON public.competition_entries FOR UPDATE TO authenticated
  USING ((SELECT private.is_nexus_admin()) OR private.is_team_coach(team_id))
  WITH CHECK (
    (SELECT private.is_nexus_admin())
    OR (
      private.is_team_coach(team_id)
      AND status IN ('registered','withdrawn')
      AND season_id IS NOT NULL
      AND EXISTS (
        SELECT 1
        FROM public.competitions c
        JOIN public.nexus_league_seasons ls
          ON ls.competition_id=c.id AND ls.season_id=competition_entries.season_id
        WHERE c.id=competition_entries.competition_id
          AND c.nexus_league_key IS NOT NULL
          AND ls.status='registration'
      )
    )
  );

CREATE OR REPLACE FUNCTION public.nexus_create_league_season(
  p_league_key text,
  p_season_label text,
  p_starts_at timestamptz DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = pg_catalog, public, private
AS $$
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
  SET season_id=v_season_id,status='registration',
      start_date=p_starts_at
  WHERE id=v_comp.id;

  RETURN v_season_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.nexus_set_league_entry_status(
  p_entry_id uuid,
  p_status text
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = pg_catalog, public, private
AS $$
DECLARE v_uid uuid := auth.uid();
BEGIN
  IF v_uid IS NULL OR NOT private.is_nexus_admin() THEN
    RAISE EXCEPTION 'Solo administración puede confirmar inscripciones.';
  END IF;
  IF p_status NOT IN ('registered','confirmed','withdrawn') THEN
    RAISE EXCEPTION 'Estado de inscripción no válido.';
  END IF;
  UPDATE public.competition_entries e
  SET status=p_status
  FROM public.competitions c, public.teams t
  WHERE e.id=p_entry_id
    AND c.id=e.competition_id
    AND t.id=e.team_id
    AND c.nexus_league_key IS NOT NULL
    AND e.season_id IS NOT NULL
    AND (p_status <> 'confirmed' OR t.approval_status='approved');
  IF NOT FOUND THEN RAISE EXCEPTION 'No se encontró la inscripción de liga.'; END IF;
  RETURN true;
END;
$$;

CREATE OR REPLACE FUNCTION public.nexus_generate_league_fixtures(p_season_id uuid)
RETURNS integer
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = pg_catalog, public, private
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_comp public.competitions%rowtype;
  v_teams uuid[];
  v_n integer;
  v_round integer;
  v_leg integer;
  v_i integer;
  v_home uuid;
  v_away uuid;
  v_match_id uuid;
  v_count integer := 0;
BEGIN
  IF v_uid IS NULL OR NOT private.is_nexus_admin() THEN
    RAISE EXCEPTION 'Solo administración puede generar el calendario.';
  END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended(p_season_id::text,9842));

  SELECT c.* INTO v_comp
  FROM public.competitions c
  JOIN public.nexus_league_seasons ls
    ON ls.competition_id=c.id AND ls.season_id=p_season_id
  WHERE c.nexus_league_key IS NOT NULL
  FOR UPDATE OF c;
  IF NOT FOUND THEN RAISE EXCEPTION 'La temporada no pertenece a una de las tres ligas oficiales.'; END IF;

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
            v_match_id:=NULL;
            INSERT INTO public.matches
              (season_id,home_team_id,away_team_id,status,competition_id)
            VALUES
              (p_season_id,v_away,v_home,'scheduled',v_comp.id)
            RETURNING id INTO v_match_id;
            INSERT INTO public.league_fixtures
              (season_id,home_team_id,away_team_id,leg,round_number,match_id,status)
            VALUES
              (p_season_id,v_away,v_home,2,(v_n-1)+v_round,v_match_id,'pending');
          ELSE
            v_match_id:=NULL;
            INSERT INTO public.matches
              (season_id,home_team_id,away_team_id,status,competition_id)
            VALUES
              (p_season_id,v_home,v_away,'scheduled',v_comp.id)
            RETURNING id INTO v_match_id;
            INSERT INTO public.league_fixtures
              (season_id,home_team_id,away_team_id,leg,round_number,match_id,status)
            VALUES
              (p_season_id,v_home,v_away,1,v_round,v_match_id,'pending');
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
$$;

REVOKE ALL ON FUNCTION public.nexus_create_league_season(text,text,timestamptz) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.nexus_create_league_season(text,text,timestamptz) TO authenticated;
REVOKE ALL ON FUNCTION public.nexus_set_league_entry_status(uuid,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.nexus_set_league_entry_status(uuid,text) TO authenticated;
REVOKE ALL ON FUNCTION public.nexus_generate_league_fixtures(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.nexus_generate_league_fixtures(uuid) TO authenticated;
