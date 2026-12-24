-- Split write policies from read policies to avoid duplicate permissive SELECT paths.
DROP POLICY competition_announcements_admin_write ON public.competition_announcements;
CREATE POLICY competition_announcements_admin_insert ON public.competition_announcements
FOR INSERT TO authenticated WITH CHECK ((SELECT private.is_nexus_admin()));
CREATE POLICY competition_announcements_admin_update ON public.competition_announcements
FOR UPDATE TO authenticated USING ((SELECT private.is_nexus_admin())) WITH CHECK ((SELECT private.is_nexus_admin()));
CREATE POLICY competition_announcements_admin_delete ON public.competition_announcements
FOR DELETE TO authenticated USING ((SELECT private.is_nexus_admin()));

DROP POLICY competition_media_admin_write ON public.competition_media;
CREATE POLICY competition_media_admin_insert ON public.competition_media
FOR INSERT TO authenticated WITH CHECK ((SELECT private.is_nexus_admin()));
CREATE POLICY competition_media_admin_update ON public.competition_media
FOR UPDATE TO authenticated USING ((SELECT private.is_nexus_admin())) WITH CHECK ((SELECT private.is_nexus_admin()));
CREATE POLICY competition_media_admin_delete ON public.competition_media
FOR DELETE TO authenticated USING ((SELECT private.is_nexus_admin()));

DROP POLICY competition_rules_admin_write ON public.competition_rules;
CREATE POLICY competition_rules_admin_insert ON public.competition_rules
FOR INSERT TO authenticated WITH CHECK ((SELECT private.is_nexus_admin()));
CREATE POLICY competition_rules_admin_update ON public.competition_rules
FOR UPDATE TO authenticated USING ((SELECT private.is_nexus_admin())) WITH CHECK ((SELECT private.is_nexus_admin()));
CREATE POLICY competition_rules_admin_delete ON public.competition_rules
FOR DELETE TO authenticated USING ((SELECT private.is_nexus_admin()));

DROP POLICY scouting_profiles_self_write ON public.scouting_profiles;
CREATE POLICY scouting_profiles_self_insert ON public.scouting_profiles
FOR INSERT TO authenticated WITH CHECK (profile_id = (SELECT auth.uid()));
CREATE POLICY scouting_profiles_self_update ON public.scouting_profiles
FOR UPDATE TO authenticated USING (profile_id = (SELECT auth.uid())) WITH CHECK (profile_id = (SELECT auth.uid()));
CREATE POLICY scouting_profiles_self_delete ON public.scouting_profiles
FOR DELETE TO authenticated USING (profile_id = (SELECT auth.uid()));

-- Keep the feed index; the public index was identical.
DROP INDEX public.competition_media_public_idx;
