-- NEXUS PRO LEAGUE: secure transfer requests and serialize roster-capacity checks.
-- A narrow SECURITY DEFINER predicate avoids team_members RLS hiding the source roster
-- when a coach requests an incoming player from another club.
create or replace function private.nexus_transfer_player_source_matches(
  p_player_id uuid,
  p_from_team_id uuid,
  p_to_team_id uuid
)
returns boolean
language plpgsql
stable
security definer
set search_path to 'pg_catalog', 'public'
as $function$
begin
  if not private.is_nexus_admin()
     and not (
       (p_from_team_id is not null and private.is_team_coach(p_from_team_id))
       or (p_to_team_id is not null and private.is_team_coach(p_to_team_id))
     ) then
    return false;
  end if;

  if p_from_team_id is null then
    return not exists (
      select 1
      from public.team_members tm
      where tm.profile_id = p_player_id
        and tm.membership_role = 'player'
    );
  end if;

  return exists (
    select 1
    from public.team_members tm
    where tm.profile_id = p_player_id
      and tm.team_id = p_from_team_id
      and tm.membership_role = 'player'
  );
end;
$function$;

revoke all on function private.nexus_transfer_player_source_matches(uuid, uuid, uuid) from public, anon, authenticated;
grant execute on function private.nexus_transfer_player_source_matches(uuid, uuid, uuid) to authenticated;

create or replace function private.nexus_player_has_active_premium(
  p_player_id uuid,
  p_from_team_id uuid,
  p_to_team_id uuid
)
returns boolean
language sql
stable
security definer
set search_path to 'pg_catalog', 'public'
as $function$
  select
    (
      private.is_nexus_admin()
      or (p_from_team_id is not null and private.is_team_coach(p_from_team_id))
      or (p_to_team_id is not null and private.is_team_coach(p_to_team_id))
    )
    and exists (
      select 1
      from public.player_memberships pm
      where pm.profile_id = p_player_id
        and pm.status = 'active'
        and (pm.starts_at is null or pm.starts_at <= now())
        and (pm.ends_at is null or pm.ends_at > now())
    );
$function$;

revoke all on function private.nexus_player_has_active_premium(uuid, uuid, uuid) from public, anon, authenticated;
grant execute on function private.nexus_player_has_active_premium(uuid, uuid, uuid) to authenticated;



-- This migration is committed to the feature branch only; it is not applied to production here.

drop policy if exists league_transfers_coach_request on public.league_transfers;

create policy league_transfers_coach_request
on public.league_transfers
for insert
to authenticated
with check (
  requested_by = (select auth.uid())
  and (
    private.is_nexus_admin()
    or (
      movement_type in ('Fichaje', 'Traspaso', 'Cesión', 'Regreso a agentes libres')
      and (from_team_id is not null or to_team_id is not null)
      and from_team_id is distinct from to_team_id
      and (
        (from_team_id is not null and private.is_team_coach(from_team_id))
        or (to_team_id is not null and private.is_team_coach(to_team_id))
      )
      and (
        (from_team_id is not null and private.nexus_transfer_player_source_matches(player_id, from_team_id, to_team_id))
        or (from_team_id is null and private.nexus_transfer_player_source_matches(player_id, null, to_team_id))
      )
      and (
        exists (
          select 1
          from public.league_settings ls
          where ls.season_id = league_transfers.season_id
            and ls.season_start is not null
            and ls.season_end is not null
            and ls.season_end > ls.season_start
            and now() >= ls.season_start + ((ls.season_end - ls.season_start) / 2)
            and now() < ls.season_start + ((ls.season_end - ls.season_start) / 2) + interval '5 days'
        )
        or (
          private.nexus_player_has_active_premium(player_id, from_team_id, to_team_id)
          and (
            to_team_id is null
            or (from_team_id is null and to_team_id is not null)
          )
        )
      )
    )
  )
);

create or replace function public.nexus_process_transfer(p_transfer_id uuid, p_approve boolean)
returns text
language plpgsql
set search_path to 'public', 'private', 'pg_temp'
as $function$
declare
  v public.league_transfers%rowtype;
  v_count integer;
  v_capacity integer;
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

      select 18 + coalesce((
        select quantity
        from public.team_extra_slots
        where team_id = v.to_team_id
          and status = 'active'
      ), 0)
      into v_capacity;

      if v_count >= v_capacity then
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
