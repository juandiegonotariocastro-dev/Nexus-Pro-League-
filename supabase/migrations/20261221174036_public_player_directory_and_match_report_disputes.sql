-- Safe public player directory: exposes only competition identity data.
create or replace view public.public_player_directory
with (security_invoker=false)
as
select
  p.id,
  p.gamertag,
  p.primary_position,
  p.secondary_position,
  p.jersey_number,
  tm.team_id,
  t.name as team_name,
  t.badge_url as team_badge_url,
  tm.membership_role
from public.profiles p
left join lateral (
  select m.team_id,m.membership_role
  from public.team_members m
  where m.profile_id=p.id
  order by case m.membership_role when 'head_coach' then 1 when 'co_coach' then 2 else 3 end,
           m.created_at desc
  limit 1
) tm on true
left join public.teams t
  on t.id=tm.team_id and t.approval_status='approved'
where p.role='player';

revoke all on public.public_player_directory from public;
grant select on public.public_player_directory to anon,authenticated;

-- A DT can flag the opposing DT's report as disputed, with a reason.
create or replace function private.nexus_dispute_opponent_match_report(
  p_match_id uuid,
  p_reason text
) returns jsonb
language plpgsql
security definer
set search_path to 'pg_catalog','public','private'
as $function$
declare
  v_uid uuid:=auth.uid();
  v_match public.matches%rowtype;
  v_team_id uuid;
  v_opponent_id uuid;
  v_reason text:=left(btrim(coalesce(p_reason,'')),500);
  v_report_id uuid;
begin
  if v_uid is null then raise exception 'Debes iniciar sesión.'; end if;
  if v_reason='' then raise exception 'Explica brevemente la discrepancia.'; end if;
  select * into v_match from public.matches where id=p_match_id for update;
  if not found then raise exception 'Partido no encontrado.'; end if;
  if v_match.status='finished' then raise exception 'El resultado ya está confirmado; solicita revisión a administración.'; end if;

  if private.is_nexus_admin() then
    select r.id into v_report_id
    from public.match_team_reports r
    where r.match_id=p_match_id and r.status='submitted'
    order by r.submitted_at desc limit 1;
  else
    select tm.team_id into v_team_id
    from public.team_members tm
    where tm.profile_id=v_uid
      and tm.membership_role in ('head_coach','co_coach')
      and tm.team_id in (v_match.home_team_id,v_match.away_team_id)
    limit 1;
    if v_team_id is null then raise exception 'Solo los DT participantes pueden disputar un acta.'; end if;
    v_opponent_id:=case when v_team_id=v_match.home_team_id then v_match.away_team_id else v_match.home_team_id end;
    select r.id into v_report_id
    from public.match_team_reports r
    where r.match_id=p_match_id and r.team_id=v_opponent_id and r.status='submitted'
    for update;
  end if;

  if v_report_id is null then raise exception 'No existe un reporte rival pendiente de revisión.'; end if;
  update public.match_team_reports
  set status='disputed',disputed_reason=v_reason,updated_at=now()
  where id=v_report_id;

  return jsonb_build_object('status','disputed','message','El acta quedó marcada con discrepancia. El DT que la envió puede corregirla.');
end;
$function$;

create or replace function public.nexus_dispute_opponent_match_report(
  p_match_id uuid,p_reason text
) returns jsonb
language sql
security invoker
set search_path to 'pg_catalog','public','private'
as $function$
  select private.nexus_dispute_opponent_match_report(p_match_id,p_reason);
$function$;

revoke all on function private.nexus_dispute_opponent_match_report(uuid,text) from public,anon;
grant execute on function private.nexus_dispute_opponent_match_report(uuid,text) to authenticated;
revoke all on function public.nexus_dispute_opponent_match_report(uuid,text) from public,anon;
grant execute on function public.nexus_dispute_opponent_match_report(uuid,text) to authenticated;
