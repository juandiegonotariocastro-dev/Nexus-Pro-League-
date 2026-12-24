-- Limit player responses on scouting requests to status/response only.
-- Protect notification content so a recipient can only mark their own item as read.

CREATE OR REPLACE FUNCTION private.nexus_guard_scouting_request_update()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, private
AS $function$
DECLARE
  v_uid uuid := auth.uid();
BEGIN
  IF private.is_nexus_admin() THEN
    RETURN NEW;
  END IF;

  IF v_uid IS NULL OR OLD.scouting_profile_id IS DISTINCT FROM NEW.scouting_profile_id
     OR NOT EXISTS (
       SELECT 1 FROM public.scouting_profiles sp
       WHERE sp.id = OLD.scouting_profile_id AND sp.profile_id = v_uid
     ) THEN
    RAISE EXCEPTION 'No tienes permiso para modificar esta solicitud.';
  END IF;

  IF NEW.team_id IS DISTINCT FROM OLD.team_id
     OR NEW.requested_by IS DISTINCT FROM OLD.requested_by
     OR NEW.message IS DISTINCT FROM OLD.message
     OR NEW.created_at IS DISTINCT FROM OLD.created_at THEN
    RAISE EXCEPTION 'Los datos originales de la solicitud no se pueden modificar.';
  END IF;

  IF OLD.status <> 'pending' OR NEW.status NOT IN ('accepted','rejected') THEN
    RAISE EXCEPTION 'Solo puedes responder una solicitud pendiente.';
  END IF;

  IF length(coalesce(NEW.response,'')) > 1000 THEN
    RAISE EXCEPTION 'La respuesta supera el límite permitido.';
  END IF;

  RETURN NEW;
END;
$function$;

REVOKE ALL ON FUNCTION private.nexus_guard_scouting_request_update() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS nexus_guard_scouting_request_update ON public.scouting_requests;
CREATE TRIGGER nexus_guard_scouting_request_update
BEFORE UPDATE ON public.scouting_requests
FOR EACH ROW
EXECUTE FUNCTION private.nexus_guard_scouting_request_update();

DROP POLICY IF EXISTS scouting_requests_team_insert ON public.scouting_requests;
CREATE POLICY scouting_requests_team_insert
ON public.scouting_requests
FOR INSERT TO authenticated
WITH CHECK (
  requested_by = (SELECT auth.uid())
  AND (SELECT private.is_team_coach(scouting_requests.team_id))
  AND EXISTS (
    SELECT 1 FROM public.scouting_profiles sp
    WHERE sp.id = scouting_requests.scouting_profile_id
      AND sp.status = 'active'
  )
);

CREATE OR REPLACE FUNCTION private.nexus_guard_notification_update()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, private
AS $function$
DECLARE
  v_uid uuid := auth.uid();
BEGIN
  IF private.is_nexus_admin() THEN
    RETURN NEW;
  END IF;

  IF v_uid IS NULL OR OLD.profile_id IS DISTINCT FROM v_uid
     OR NEW.profile_id IS DISTINCT FROM OLD.profile_id THEN
    RAISE EXCEPTION 'No tienes permiso para modificar esta notificación.';
  END IF;

  IF NEW.notification_type IS DISTINCT FROM OLD.notification_type
     OR NEW.title IS DISTINCT FROM OLD.title
     OR NEW.body IS DISTINCT FROM OLD.body
     OR NEW.reference_id IS DISTINCT FROM OLD.reference_id
     OR NEW.href IS DISTINCT FROM OLD.href
     OR NEW.created_at IS DISTINCT FROM OLD.created_at THEN
    RAISE EXCEPTION 'El contenido de la notificación es de solo lectura.';
  END IF;

  RETURN NEW;
END;
$function$;

REVOKE ALL ON FUNCTION private.nexus_guard_notification_update() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS nexus_guard_notification_update ON public.notifications;
CREATE TRIGGER nexus_guard_notification_update
BEFORE UPDATE ON public.notifications
FOR EACH ROW
EXECUTE FUNCTION private.nexus_guard_notification_update();
