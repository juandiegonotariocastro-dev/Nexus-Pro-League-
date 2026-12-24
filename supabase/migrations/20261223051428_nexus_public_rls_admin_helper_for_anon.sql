-- Public RLS read policies evaluate this helper for published rows and admin-only rows.
-- The helper only returns whether auth.uid() belongs to the admin role; private schema is not exposed through PostgREST.
grant execute on function private.is_nexus_admin() to anon, authenticated;
