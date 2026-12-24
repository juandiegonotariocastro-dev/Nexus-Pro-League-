-- General NEXUS Newsroom announcements, independent from a specific competition.
CREATE TABLE IF NOT EXISTS public.nexus_newsroom_announcements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  author_profile_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  title text NOT NULL CHECK (length(btrim(title)) BETWEEN 3 AND 160),
  body text NOT NULL CHECK (length(btrim(body)) BETWEEN 3 AND 10000),
  announcement_type text NOT NULL DEFAULT 'general'
    CHECK (announcement_type IN ('general','official','press_release','maintenance')),
  pinned boolean NOT NULL DEFAULT false,
  published boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS nexus_newsroom_announcements_public_idx
  ON public.nexus_newsroom_announcements(published,pinned DESC,created_at DESC);

ALTER TABLE public.nexus_newsroom_announcements ENABLE ROW LEVEL SECURITY;
GRANT SELECT ON public.nexus_newsroom_announcements TO anon,authenticated;
GRANT INSERT,UPDATE,DELETE ON public.nexus_newsroom_announcements TO authenticated;

DROP POLICY IF EXISTS nexus_newsroom_announcements_public_read ON public.nexus_newsroom_announcements;
CREATE POLICY nexus_newsroom_announcements_public_read
  ON public.nexus_newsroom_announcements FOR SELECT TO anon,authenticated
  USING (published=true);

DROP POLICY IF EXISTS nexus_newsroom_announcements_admin_insert ON public.nexus_newsroom_announcements;
CREATE POLICY nexus_newsroom_announcements_admin_insert
  ON public.nexus_newsroom_announcements FOR INSERT TO authenticated
  WITH CHECK (
    (SELECT private.is_nexus_admin())
    AND author_profile_id=(SELECT auth.uid())
  );

DROP POLICY IF EXISTS nexus_newsroom_announcements_admin_update ON public.nexus_newsroom_announcements;
CREATE POLICY nexus_newsroom_announcements_admin_update
  ON public.nexus_newsroom_announcements FOR UPDATE TO authenticated
  USING ((SELECT private.is_nexus_admin()))
  WITH CHECK ((SELECT private.is_nexus_admin()));

DROP POLICY IF EXISTS nexus_newsroom_announcements_admin_delete ON public.nexus_newsroom_announcements;
CREATE POLICY nexus_newsroom_announcements_admin_delete
  ON public.nexus_newsroom_announcements FOR DELETE TO authenticated
  USING ((SELECT private.is_nexus_admin()));
