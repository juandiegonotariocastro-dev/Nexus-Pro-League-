-- Keep anonymous team reads limited to approved teams without invoking admin-only helpers.
-- Authenticated users retain visibility of approved teams, their own pending teams, and admin-visible teams.
drop policy if exists nexus_public_read on public.teams;

create policy nexus_public_read_anon
on public.teams
for select
to anon
using (approval_status = 'approved');

create policy nexus_public_read_authenticated
on public.teams
for select
to authenticated
using (
  approval_status = 'approved'
  or created_by = (select auth.uid())
  or private.is_nexus_admin()
);
