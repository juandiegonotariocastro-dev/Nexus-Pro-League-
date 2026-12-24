-- Validate evidence ownership, match scope and real Storage objects before attaching files.
-- Confirmed reports are immutable; a corrected report must be resubmitted first.

CREATE OR REPLACE FUNCTION private.nexus_attach_match_evidence(
  p_match_id uuid,
  p_files jsonb
)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, private, storage, pg_temp
AS $function$
DECLARE
  v_uid uuid := auth.uid();
  v_team uuid;
  v_count integer;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Debes iniciar sesión.';
  END IF;
  IF jsonb_typeof(coalesce(p_files,'[]'::jsonb)) <> 'array' THEN
    RAISE EXCEPTION 'Los archivos deben ser una lista.';
  END IF;
  IF jsonb_array_length(coalesce(p_files,'[]'::jsonb)) > 8 THEN
    RAISE EXCEPTION 'Puedes adjuntar hasta 8 evidencias.';
  END IF;

  SELECT tm.team_id
  INTO v_team
  FROM public.team_members tm
  WHERE tm.profile_id = v_uid
    AND tm.membership_role IN ('head_coach','co_coach')
    AND tm.team_id IN (
      SELECT r.team_id
      FROM public.match_team_reports r
      WHERE r.match_id = p_match_id
        AND r.reported_by = v_uid
        AND r.status = 'submitted'
    )
  LIMIT 1;

  IF v_team IS NULL THEN
    RAISE EXCEPTION 'Solo puedes adjuntar evidencias a tu propio reporte pendiente.';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM jsonb_array_elements(coalesce(p_files,'[]'::jsonb)) f
    WHERE coalesce(f->>'path','') NOT LIKE v_uid::text||'/'||p_match_id::text||'/%'
  ) THEN
    RAISE EXCEPTION 'La ruta de evidencia no corresponde a este usuario y partido.';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM jsonb_array_elements(coalesce(p_files,'[]'::jsonb)) f
    WHERE NOT EXISTS (
      SELECT 1
      FROM storage.objects o
      WHERE o.bucket_id = 'match-evidence'
        AND o.name = f->>'path'
    )
  ) THEN
    RAISE EXCEPTION 'No se encontró uno de los archivos en el almacenamiento privado.';
  END IF;

  UPDATE public.match_team_reports
  SET evidence_files = coalesce(p_files,'[]'::jsonb),
      updated_at = now()
  WHERE match_id = p_match_id
    AND team_id = v_team
    AND reported_by = v_uid
    AND status = 'submitted';

  GET DIAGNOSTICS v_count = ROW_COUNT;
  IF v_count = 0 THEN
    RAISE EXCEPTION 'No se encontró tu reporte pendiente.';
  END IF;

  RETURN v_count;
END;
$function$;

REVOKE ALL ON FUNCTION private.nexus_attach_match_evidence(uuid,jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION private.nexus_attach_match_evidence(uuid,jsonb) TO authenticated;
