CREATE OR REPLACE FUNCTION private.nexus_save_match_lineup(p_match_id uuid, p_formation_name text, p_slots jsonb)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'private'
AS $function$
declare
  v_uid uuid := auth.uid();
  v_match public.matches%rowtype;
  v_team_id uuid;
  v_id uuid;
  v_count integer;
begin
  if v_uid is null then raise exception 'Debes iniciar sesión.'; end if;
  select * into v_match from public.matches where id=p_match_id for update;
  if not found then raise exception 'Partido no encontrado.'; end if;
  if v_match.status='finished' then raise exception 'El partido ya está confirmado; la alineación está bloqueada.'; end if;
  select tm.team_id into v_team_id
  from public.team_members tm
  where tm.profile_id=v_uid
    and tm.membership_role in ('head_coach','co_coach')
    and tm.team_id in (v_match.home_team_id,v_match.away_team_id)
  limit 1;
  if v_team_id is null or not private.is_team_coach(v_team_id) then
    raise exception 'Solo el DT de uno de los equipos puede guardar su alineación.';
  end if;
  if exists (select 1 from public.match_team_reports where match_id=p_match_id and team_id=v_team_id) then
    raise exception 'Ya enviaste tu reporte; la alineación quedó bloqueada.';
  end if;
  if coalesce(length(trim(p_formation_name)),0)=0 then raise exception 'Indica la formación.'; end if;
  if jsonb_typeof(coalesce(p_slots,'[]'::jsonb)) <> 'array' then raise exception 'La alineación debe ser una lista de jugadores.'; end if;
  v_count := jsonb_array_length(coalesce(p_slots,'[]'::jsonb));
  if v_count < 1 or v_count > 30 then raise exception 'La alineación debe contener entre 1 y 30 jugadores.'; end if;
  if exists (
    select 1 from jsonb_to_recordset(p_slots) as x(player_id uuid, position_code text, slot_type text, played boolean)
    where x.player_id is null
       or coalesce(trim(x.position_code),'')=''
       or coalesce(x.slot_type,'starter') not in ('starter','substitute')
  ) then raise exception 'Hay jugadores o posiciones inválidas en la alineación.'; end if;
  if (select count(*) from jsonb_to_recordset(p_slots) as x(player_id uuid)) <>
     (select count(distinct x.player_id) from jsonb_to_recordset(p_slots) as x(player_id uuid)) then
    raise exception 'No puedes repetir jugadores en la alineación.';
  end if;
  if exists (
    select 1
    from jsonb_to_recordset(p_slots) as x(player_id uuid)
    where not exists (
      select 1 from public.team_members tm
      where tm.profile_id=x.player_id and tm.team_id=v_team_id and tm.membership_role='player'
    )
  ) then raise exception 'Todos los jugadores de la alineación deben pertenecer a tu equipo.'; end if;
  if exists (
    select 1 from jsonb_to_recordset(p_slots) as x(player_id uuid)
    join public.profiles p on p.id=x.player_id
    where p.red_card_ban>0
  ) then raise exception 'Un jugador seleccionado está sancionado y no puede ser convocado.'; end if;

  insert into public.match_team_lineups(match_id,team_id,submitted_by,formation_name,slots,updated_at)
  values(p_match_id,v_team_id,v_uid,trim(p_formation_name),p_slots,now())
  on conflict(match_id,team_id) do update
    set submitted_by=excluded.submitted_by,
        formation_name=excluded.formation_name,
        slots=excluded.slots,
        updated_at=now()
  returning id into v_id;
  return v_id;
end;
$function$
;
