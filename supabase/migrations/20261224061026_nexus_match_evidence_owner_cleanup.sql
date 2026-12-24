-- Restrict evidence uploads to DTs participating in the referenced match.
-- Permit owners to clean up orphan uploads, but not files already attached to a report.

DROP POLICY IF EXISTS "Match evidence upload by owner" ON storage.objects;
CREATE POLICY "Match evidence upload by match participant"
ON storage.objects
FOR INSERT TO authenticated
WITH CHECK (
  bucket_id = 'match-evidence'
  AND split_part(objects.name, '/', 1) = (SELECT auth.uid())::text
  AND EXISTS (
    SELECT 1
    FROM public.matches m
    WHERE m.id = split_part(objects.name, '/', 2)::uuid
      AND (
        private.is_team_coach(m.home_team_id)
        OR private.is_team_coach(m.away_team_id)
      )
  )
);

DROP POLICY IF EXISTS "Match evidence delete by owner" ON storage.objects;
CREATE POLICY "Match evidence delete orphan upload by owner"
ON storage.objects
FOR DELETE TO authenticated
USING (
  bucket_id = 'match-evidence'
  AND (
    private.is_nexus_admin()
    OR (
      split_part(objects.name, '/', 1) = (SELECT auth.uid())::text
      AND NOT EXISTS (
        SELECT 1
        FROM public.match_team_reports r
        WHERE r.reported_by = (SELECT auth.uid())
          AND r.evidence_files @> jsonb_build_array(
            jsonb_build_object('path', objects.name)
          )
      )
    )
  )
);
