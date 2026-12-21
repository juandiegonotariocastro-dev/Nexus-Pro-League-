CREATE POLICY nexus_draft_registration_read_own ON public.draft_registrations FOR SELECT TO authenticated USING (profile_id = (SELECT auth.uid()));
CREATE POLICY nexus_draft_registration_insert_own ON public.draft_registrations FOR INSERT TO authenticated WITH CHECK (profile_id = (SELECT auth.uid()) AND status = 'registered');
