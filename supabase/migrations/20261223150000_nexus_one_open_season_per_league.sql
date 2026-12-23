-- Prevent two simultaneously open seasons in one official league.
CREATE OR REPLACE FUNCTION public.nexus_create_league_season(
  p_league_key text,
  p_season_label text,
  p_starts_at timestamptz DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = pg_catalog, public, private
AS $nexus_season_guard$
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

  IF EXISTS (
    SELECT 1 FROM public.nexus_league_seasons
    WHERE competition_id=v_comp.id AND status IN ('registration','active')
  ) THEN
    RAISE EXCEPTION 'Esta liga ya tiene una temporada abierta. Finalízala o cancélala antes de crear otra.';
  END IF;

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
$nexus_season_guard$;

REVOKE ALL ON FUNCTION public.nexus_create_league_season(text,text,timestamptz) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.nexus_create_league_season(text,text,timestamptz) TO authenticated;
