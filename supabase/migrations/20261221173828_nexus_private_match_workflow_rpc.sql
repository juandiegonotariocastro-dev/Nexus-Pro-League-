alter function public.nexus_save_match_lineup(uuid,text,jsonb) set schema private;
alter function public.nexus_submit_team_match_report(uuid,integer,integer,jsonb) set schema private;
alter function public.nexus_confirm_opponent_match_report(uuid) set schema private;

create or replace function public.nexus_save_match_lineup(
  p_match_id uuid, p_formation_name text, p_slots jsonb
) returns uuid
language sql
security invoker
set search_path to 'pg_catalog','public','private'
as $function$
  select private.nexus_save_match_lineup(p_match_id,p_formation_name,p_slots);
$function$;

create or replace function public.nexus_submit_team_match_report(
  p_match_id uuid, p_goals_for integer, p_goals_against integer, p_player_stats jsonb default '[]'::jsonb
) returns uuid
language sql
security invoker
set search_path to 'pg_catalog','public','private'
as $function$
  select private.nexus_submit_team_match_report(p_match_id,p_goals_for,p_goals_against,p_player_stats);
$function$;

create or replace function public.nexus_confirm_opponent_match_report(
  p_match_id uuid
) returns jsonb
language sql
security invoker
set search_path to 'pg_catalog','public','private'
as $function$
  select private.nexus_confirm_opponent_match_report(p_match_id);
$function$;

grant usage on schema private to authenticated;
revoke all on function private.nexus_save_match_lineup(uuid,text,jsonb) from public;
revoke all on function private.nexus_submit_team_match_report(uuid,integer,integer,jsonb) from public;
revoke all on function private.nexus_confirm_opponent_match_report(uuid) from public;
grant execute on function private.nexus_save_match_lineup(uuid,text,jsonb) to authenticated;
grant execute on function private.nexus_submit_team_match_report(uuid,integer,integer,jsonb) to authenticated;
grant execute on function private.nexus_confirm_opponent_match_report(uuid) to authenticated;

revoke all on function public.nexus_save_match_lineup(uuid,text,jsonb) from public;
revoke all on function public.nexus_submit_team_match_report(uuid,integer,integer,jsonb) from public;
revoke all on function public.nexus_confirm_opponent_match_report(uuid) from public;
grant execute on function public.nexus_save_match_lineup(uuid,text,jsonb) to authenticated;
grant execute on function public.nexus_submit_team_match_report(uuid,integer,integer,jsonb) to authenticated;
grant execute on function public.nexus_confirm_opponent_match_report(uuid) to authenticated;
