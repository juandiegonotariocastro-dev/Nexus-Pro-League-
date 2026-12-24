-- Remove the remaining legacy paid extra-slot RPC overload.
-- The old migration dropped the integer signature, while the deployed function
-- uses smallint. Keep both drops idempotent so no paid request endpoint remains.
drop function if exists public.nexus_request_extra_slots(smallint);
drop function if exists public.nexus_request_extra_slots(integer);
