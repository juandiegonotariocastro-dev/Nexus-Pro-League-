-- These SECURITY DEFINER functions are trigger entry points, not public RPC endpoints.
-- PostgreSQL does not require callers to hold EXECUTE on a trigger function at row-change time;
-- privileges are checked when the trigger is created.
revoke all on function public.nexus_create_base_card_for_new_profile() from public, anon, authenticated;
revoke all on function public.nexus_match_finish_refresh_cards() from public, anon, authenticated;
revoke all on function public.nexus_match_stats_refresh_cards() from public, anon, authenticated;
