create or replace function public.nexus_record_draft_pick(
  p_season_id uuid,
  p_team_id uuid,
  p_player_id uuid,
  p_pick_number integer
)
returns table(id uuid, pick_number integer, team_id uuid, player_id uuid)
language plpgsql
security invoker
set search_path = pg_catalog, public, private
as $$
declare
  v_next integer;
  v_pick_id uuid;
begin
  if auth.uid() is null or not private.is_nexus_admin() then
    raise exception 'Solo el administrador puede confirmar selecciones del Draft.';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(p_season_id::text, 7319));
  perform 1 from public.seasons s where s.id=p_season_id for update;
  if not found then raise exception 'La temporada indicada no existe.'; end if;
  select coalesce(max(dp.pick_number),0)+1 into v_next
  from public.draft_picks dp where dp.season_id=p_season_id;
  if p_pick_number is distinct from v_next then
    raise exception 'Número de selección incorrecto. La siguiente selección debe ser %.',v_next;
  end if;
  if not exists(select 1 from public.draft_team_order o where o.season_id=p_season_id and o.team_id=p_team_id) then
    raise exception 'El equipo no pertenece al orden oficial del Draft de esta temporada.';
  end if;
  if not exists(select 1 from public.profiles p where p.id=p_player_id and p.role='player') then
    raise exception 'El jugador no existe o no tiene un perfil de jugador válido.';
  end if;
  if not exists(select 1 from public.draft_registrations dr where dr.season_id=p_season_id and dr.profile_id=p_player_id and dr.status='registered') then
    raise exception 'El jugador no está inscrito en el Draft de esta temporada.';
  end if;
  if exists(select 1 from public.draft_picks dp where dp.season_id=p_season_id and dp.player_id=p_player_id) then
    raise exception 'Este jugador ya fue seleccionado en esta temporada.';
  end if;
  if exists(select 1 from public.team_members tm where tm.profile_id=p_player_id) then
    raise exception 'Este jugador ya pertenece a una plantilla.';
  end if;

  insert into public.draft_picks(season_id,team_id,player_id,pick_number)
  values(p_season_id,p_team_id,p_player_id,p_pick_number)
  returning draft_picks.id into v_pick_id;

  insert into public.team_members(team_id,profile_id,membership_role)
  values(p_team_id,p_player_id,'player');

  return query select v_pick_id,p_pick_number,p_team_id,p_player_id;
end;
$$;
