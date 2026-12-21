drop policy if exists nexus_public_read on public.teams;
create policy nexus_public_read
on public.teams
for select
to anon, authenticated
using (
  approval_status = 'approved'
  or created_by = (select auth.uid())
  or private.is_nexus_admin()
);
