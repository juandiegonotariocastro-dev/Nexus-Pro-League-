-- Make the legacy membership table explicitly deny all browser roles.
CREATE POLICY player_memberships_no_client_access
ON public.player_memberships
FOR ALL TO anon, authenticated
USING (false)
WITH CHECK (false);
