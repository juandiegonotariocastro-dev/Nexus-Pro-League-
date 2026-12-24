-- Relampago results are admin-entered and advancement is invoked only by trusted server-side flows.
-- Prevent DTs and other authenticated clients from advancing brackets manually.

REVOKE ALL ON FUNCTION public.nexus_advance_relampago(uuid) FROM PUBLIC, anon, authenticated;
