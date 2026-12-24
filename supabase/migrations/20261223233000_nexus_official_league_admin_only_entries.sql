-- Official league registrations are managed exclusively by NEXUS administration.
-- DT self-registration remains available for non-Nexus competitions (e.g. Relampago).
DROP POLICY IF EXISTS competition_entries_insert_access ON public.competition_entries;

CREATE POLICY competition_entries_insert_access
ON public.competition_entries
FOR INSERT TO authenticated
WITH CHECK (
  (SELECT private.is_nexus_admin())
  OR (
    private.is_team_coach(team_id)
    AND status = 'registered'
    AND EXISTS (
      SELECT 1
      FROM public.competitions c
      WHERE c.id = competition_entries.competition_id
        AND c.nexus_league_key IS NULL
        AND c.status IN ('upcoming', 'registration')
    )
  )
);
