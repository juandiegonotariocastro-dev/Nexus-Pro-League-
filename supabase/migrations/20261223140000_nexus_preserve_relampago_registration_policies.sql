-- Preserve legacy Relámpago and non-league competition registration while scoping official leagues by season.
DROP POLICY IF EXISTS competition_entries_insert_access ON public.competition_entries;
CREATE POLICY competition_entries_insert_access
  ON public.competition_entries FOR INSERT TO authenticated
  WITH CHECK (
    (SELECT private.is_nexus_admin())
    OR (
      private.is_team_coach(team_id)
      AND status='registered'
      AND EXISTS (
        SELECT 1
        FROM public.competitions c
        WHERE c.id=competition_entries.competition_id
          AND c.status IN ('upcoming','registration')
          AND (
            c.nexus_league_key IS NULL
            OR (
              competition_entries.season_id IS NOT NULL
              AND EXISTS (
                SELECT 1
                FROM public.nexus_league_seasons ls
                WHERE ls.competition_id=c.id
                  AND ls.season_id=competition_entries.season_id
                  AND ls.status='registration'
              )
              AND EXISTS (
                SELECT 1 FROM public.teams t
                WHERE t.id=competition_entries.team_id
                  AND t.approval_status='approved'
              )
            )
          )
      )
    )
  );

DROP POLICY IF EXISTS competition_entries_update_access ON public.competition_entries;
CREATE POLICY competition_entries_update_access
  ON public.competition_entries FOR UPDATE TO authenticated
  USING (
    (SELECT private.is_nexus_admin())
    OR private.is_team_coach(team_id)
  )
  WITH CHECK (
    (SELECT private.is_nexus_admin())
    OR (
      private.is_team_coach(team_id)
      AND status IN ('registered','withdrawn')
      AND EXISTS (
        SELECT 1
        FROM public.competitions c
        WHERE c.id=competition_entries.competition_id
          AND (
            c.nexus_league_key IS NULL
            OR (
              competition_entries.season_id IS NOT NULL
              AND EXISTS (
                SELECT 1
                FROM public.nexus_league_seasons ls
                WHERE ls.competition_id=c.id
                  AND ls.season_id=competition_entries.season_id
                  AND ls.status='registration'
              )
            )
          )
      )
    )
  );

CREATE UNIQUE INDEX IF NOT EXISTS competition_entries_non_league_team_uidx
  ON public.competition_entries(competition_id,team_id)
  WHERE season_id IS NULL;
