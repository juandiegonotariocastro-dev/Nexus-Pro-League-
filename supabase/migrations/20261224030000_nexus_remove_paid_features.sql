-- NEXUS PRO LEAGUE: remove paid entitlements and enforce a hard 18-player roster cap.

-- This migration removes the Premium bypass from transfers, disables legacy paid tables/RPCs,

-- and enforces the same hard cap at both Draft and transfer approval boundaries.

drop policy if exists league_transfers_coach_request on public.league_transfers;
create policy league_transfers_coach_request on public.league_transfers for insert to authenticated with check (
  requested_by = (select auth.uid()) and (
    private.is_nexus_admin() or (
      movement_type in ('Fichaje','Traspaso','Cesión','Regreso a agentes libres')
      and (from_team_id is not null or to_team_id is not null)
      and from_team_id is distinct from to_team_id
      and ((from_team_id is not null and private.is_team_coach(from_team_id)) or (to_team_id is not null and private.is_team_coach(to_team_id)))
      and ((from_team_id is not null and private.nexus_transfer_player_source_matches(player_id,from_team_id,to_team_id)) or (from_team_id is null and private.nexus_transfer_player_source_matches(player_id,null,to_team_id)))
      and exists (select 1 from public.league_settings ls where ls.season_id=league_transfers.season_id and ls.season_start is not null and ls.season_end is not null and ls.season_end>ls.season_start and now()>=ls.season_start+((ls.season_end-ls.season_start)/2) and now()<ls.season_start+((ls.season_end-ls.season_start)/2)+interval '5 days')
    )
  )
);

create or replace function public.nexus_record_draft_pick(
  p_season_id uuid, p_team_id uuid, p_player_id uuid, p_pick_number integer
) returns table(id uuid, pick_number integer, team_id uuid, player_id uuid)
language plpgsql security invoker set search_path = pg_catalog, public, private
as $$
declare v_next integer; v_pick_id uuid; v_roster_count integer;
begin
  if auth.uid() is null or not private.is_nexus_admin() then raise exception 'Solo el administrador puede confirmar selecciones del Draft.'; end if;
  perform pg_advisory_xact_lock(hashtextextended(p_season_id::text, 7319));
  perform 1 from public.seasons s where s.id=p_season_id for update;
  if not found then raise exception 'La temporada indicada no existe.'; end if;
  select coalesce(max(dp.pick_number),0)+1 into v_next from public.draft_picks dp where dp.season_id=p_season_id;
  if p_pick_number is distinct from v_next then raise exception 'Número de selección incorrecto. La siguiente selección debe ser %.',v_next; end if;
  if not exists(select 1 from public.draft_team_order o where o.season_id=p_season_id and o.team_id=p_team_id) then raise exception 'El equipo no pertenece al orden oficial del Draft de esta temporada.'; end if;
  perform 1 from public.teams t where t.id=p_team_id for update;
  if not found then raise exception 'El equipo indicado no existe.'; end if;
  if not exists(select 1 from public.profiles p where p.id=p_player_id and p.role='player') then raise exception 'El jugador no existe o no tiene un perfil de jugador válido.'; end if;
  if not exists(select 1 from public.draft_registrations dr where dr.season_id=p_season_id and dr.profile_id=p_player_id and dr.status='registered') then raise exception 'El jugador no está inscrito en el Draft de esta temporada.'; end if;
  if exists(select 1 from public.draft_picks dp where dp.season_id=p_season_id and dp.player_id=p_player_id) then raise exception 'Este jugador ya fue seleccionado en esta temporada.'; end if;
  if exists(select 1 from public.team_members tm where tm.profile_id=p_player_id) then raise exception 'Este jugador ya pertenece a una plantilla.'; end if;
  select count(*) into v_roster_count from public.team_members tm where tm.team_id=p_team_id and tm.membership_role='player';
  if v_roster_count >= 18 then raise exception 'El equipo ya alcanzó el límite máximo de 18 jugadores.'; end if;
  insert into public.draft_picks(season_id,team_id,player_id,pick_number) values(p_season_id,p_team_id,p_player_id,p_pick_number) returning draft_picks.id into v_pick_id;
  insert into public.team_members(team_id,profile_id,membership_role) values(p_team_id,p_player_id,'player');
  return query select v_pick_id,p_pick_number,p_team_id,p_player_id;
end; $$;

create or replace function public.nexus_process_transfer(p_transfer_id uuid, p_approve boolean)
returns text
language plpgsql
set search_path to 'public', 'private', 'pg_temp'
as $function$
declare
  v public.league_transfers%rowtype;
  v_count integer;
  v_locked_team_id uuid;
begin
  if not private.is_nexus_admin() then
    raise exception 'Solo administración puede resolver movimientos.';
  end if;

  select *
  into v
  from public.league_transfers
  where id = p_transfer_id
  for update;

  if not found then
    raise exception 'Movimiento inexistente.';
  end if;

  if v.status <> 'pending' then
    raise exception 'El movimiento ya fue resuelto.';
  end if;

  if v.movement_type not in ('Fichaje', 'Traspaso', 'Cesión', 'Regreso a agentes libres') then
    raise exception 'Tipo de movimiento no válido.';
  end if;

  if v.from_team_id is not null and v.from_team_id = v.to_team_id then
    raise exception 'El equipo de origen y destino no pueden ser iguales.';
  end if;

  if p_approve then
    -- Serialize concurrent moves for the same player, even when destinations differ.
    perform 1
    from public.profiles
    where id = v.player_id
    for update;

    if v.from_team_id is not null and not exists (
      select 1
      from public.team_members tm
      where tm.profile_id = v.player_id
        and tm.team_id = v.from_team_id
        and tm.membership_role = 'player'
    ) then
      raise exception 'La plantilla de origen cambió; revisa el movimiento.';
    end if;

    if v.from_team_id is null and exists (
      select 1
      from public.team_members tm
      where tm.profile_id = v.player_id
        and tm.membership_role = 'player'
    ) then
      raise exception 'El jugador ya pertenece a un equipo; actualiza la solicitud.';
    end if;

    if v.to_team_id is not null then
      select id
      into v_locked_team_id
      from public.teams
      where id = v.to_team_id
      for update;

      if not found then
        raise exception 'El equipo destino ya no existe.';
      end if;

      select count(*)
      into v_count
      from public.team_members
      where team_id = v.to_team_id
        and membership_role = 'player'
        and profile_id <> v.player_id;

      if v_count >= 18 then
        raise exception 'El equipo destino alcanzó su capacidad de plantilla.';
      end if;
    end if;

    delete from public.team_members
    where profile_id = v.player_id
      and membership_role = 'player';

    if v.to_team_id is not null then
      insert into public.team_members(team_id, profile_id, membership_role)
      values (v.to_team_id, v.player_id, 'player');
    end if;

    update public.league_transfers
    set status = 'approved',
        reviewed_by = auth.uid(),
        reviewed_at = now()
    where id = v.id;

    return 'Movimiento aprobado y plantilla actualizada.';
  end if;

  update public.league_transfers
  set status = 'rejected',
      reviewed_by = auth.uid(),
      reviewed_at = now()
  where id = v.id;

  return 'Movimiento rechazado.';
end
$function$;

-- Paid Premium eligibility is no longer part of NEXUS transfer authorization.
drop function if exists private.nexus_player_has_active_premium(uuid, uuid, uuid);


do $$ begin
  if to_regclass('public.player_memberships') is not null then execute 'revoke all on table public.player_memberships from public, anon, authenticated'; end if;
  if to_regclass('public.team_extra_slots') is not null then execute 'revoke all on table public.team_extra_slots from public, anon, authenticated'; end if;
end $$;
drop function if exists public.nexus_request_premium();
drop function if exists public.nexus_request_extra_slots(integer);
drop function if exists private.nexus_player_has_active_premium(uuid,uuid,uuid);

