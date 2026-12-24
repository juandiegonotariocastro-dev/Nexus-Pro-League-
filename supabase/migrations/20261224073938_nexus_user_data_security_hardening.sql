-- Harden per-user profile fields and prevent privilege/sanction self-escalation.
CREATE OR REPLACE FUNCTION private.enforce_profile_security()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = pg_catalog, public, private
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_admin boolean := COALESCE(private.is_nexus_admin(), false);
BEGIN
  IF v_uid IS NULL OR v_admin THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'INSERT' THEN
    IF NEW.id IS DISTINCT FROM v_uid
       OR NEW.role IS DISTINCT FROM 'player'
       OR NEW.coach_approved IS DISTINCT FROM false
       OR COALESCE(NEW.red_card_ban, 0) <> 0
       OR NEW.red_card_reason IS NOT NULL
       OR NEW.red_card_date IS NOT NULL
       OR NEW.red_card_source IS NOT NULL
       OR NEW.red_card_match_id IS NOT NULL THEN
      RAISE EXCEPTION 'No tienes permiso para asignar roles, aprobaciones o sanciones al crear tu perfil'
        USING ERRCODE = '42501';
    END IF;
    RETURN NEW;
  END IF;

  IF NEW.id IS DISTINCT FROM OLD.id
     OR NEW.role IS DISTINCT FROM OLD.role
     OR NEW.coach_approved IS DISTINCT FROM OLD.coach_approved
     OR NEW.created_at IS DISTINCT FROM OLD.created_at
     OR NEW.red_card_ban IS DISTINCT FROM OLD.red_card_ban
     OR NEW.red_card_reason IS DISTINCT FROM OLD.red_card_reason
     OR NEW.red_card_date IS DISTINCT FROM OLD.red_card_date
     OR NEW.red_card_source IS DISTINCT FROM OLD.red_card_source
     OR NEW.red_card_match_id IS DISTINCT FROM OLD.red_card_match_id THEN
    RAISE EXCEPTION 'No puedes modificar roles, aprobaciones, fechas de alta ni sanciones'
      USING ERRCODE = '42501';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS profiles_enforce_security ON public.profiles;
CREATE TRIGGER profiles_enforce_security
BEFORE INSERT OR UPDATE ON public.profiles
FOR EACH ROW EXECUTE FUNCTION private.enforce_profile_security();

-- Private economic and ownership records are read-only to browser clients.
REVOKE INSERT, UPDATE, DELETE ON TABLE
  public.nexus_card_wallets,
  public.nexus_card_inventory,
  public.nexus_card_credit_ledger,
  public.nexus_card_transactions,
  public.nexus_card_ownership_history,
  public.nexus_card_pack_openings,
  public.nexus_card_market_listings,
  public.nexus_card_trade_offers,
  public.nexus_card_challenge_claims,
  public.nexus_card_rating_history
FROM anon, authenticated;

-- Notifications can only be marked as read by their owner.
REVOKE INSERT, DELETE, UPDATE ON TABLE public.notifications FROM anon, authenticated;
GRANT UPDATE (read_at) ON TABLE public.notifications TO authenticated;

-- Legacy paid-membership records are retained for audit/history but are not exposed
-- or writable through the public Data API.
DO $$
DECLARE
  p record;
BEGIN
  FOR p IN
    SELECT policyname
    FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'player_memberships'
  LOOP
    EXECUTE format('DROP POLICY %I ON public.player_memberships', p.policyname);
  END LOOP;
END;
$$;
REVOKE ALL PRIVILEGES ON TABLE public.player_memberships FROM anon, authenticated;

-- The private schema remains callable only through explicit function grants/policies.
REVOKE ALL ON SCHEMA private FROM PUBLIC, anon, authenticated;
GRANT USAGE ON SCHEMA private TO anon, authenticated;
