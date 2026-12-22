-- Persist knockout penalty scores and return the actual number of scheduled matches.
alter table public.matches
  add column if not exists home_penalties integer check (home_penalties is null or home_penalties between 0 and 30),
  add column if not exists away_penalties integer check (away_penalties is null or away_penalties between 0 and 30);

create or replace function public.nexus_set_competition_match_winner(
  p_match_id uuid,
  p_winner_team_id uuid,
  p_home_penalties integer,
  p_away_penalties integer
) returns text
language plpgsql
security definer
set search_path=public,private,pg_temp
as $$
declare
  v_match public.matches%rowtype;
begin
  if not private.is_nexus_admin() then raise exception 'Solo administración puede validar el desempate.'; end if;
  select * into v_match from public.matches where id=p_match_id for update;
  if not found then raise exception 'Partido no encontrado.'; end if;
  if v_match.competition_id is null or not exists(
    select 1 from public.competitions c where c.id=v_match.competition_id and c.format='single_elimination'
  ) then raise exception 'El partido no pertenece a un torneo de eliminación directa.'; end if;
  if v_match.status<>'finished' or v_match.home_goals<>v_match.away_goals then
    raise exception 'Solo se resuelven por penales los partidos finalizados y empatados.';
  end if;
  if p_home_penalties is null or p_away_penalties is null or p_home_penalties<0 or p_away_penalties<0
    or p_home_penalties=p_away_penalties then
    raise exception 'La tanda debe tener marcadores enteros distintos y no negativos.';
  end if;
  if p_winner_team_id not in (v_match.home_team_id,v_match.away_team_id) then
    raise exception 'El ganador debe ser uno de los dos clubes del partido.';
  end if;
  if (p_home_penalties>p_away_penalties and p_winner_team_id<>v_match.home_team_id)
    or (p_away_penalties>p_home_penalties and p_winner_team_id<>v_match.away_team_id) then
    raise exception 'El ganador indicado no coincide con el resultado de la tanda.';
  end if;
  if not exists(
    select 1 from public.competition_bracket_nodes n
    where n.match_id=p_match_id and n.status='awaiting_tiebreak'
  ) then raise exception 'El bracket no tiene este partido pendiente de desempate.'; end if;
  update public.matches
    set home_penalties=p_home_penalties,away_penalties=p_away_penalties,winner_team_id=p_winner_team_id
    where id=p_match_id;
  return 'Penales registrados y ganador avanzado al siguiente cruce.';
end;
$$;
revoke all on function public.nexus_set_competition_match_winner(uuid,uuid,integer,integer) from public,anon;
grant execute on function public.nexus_set_competition_match_winner(uuid,uuid,integer,integer) to authenticated;

create or replace function public.nexus_generate_single_elimination_bracket(p_competition_id uuid)
returns integer
language plpgsql
security definer
set search_path=public,private,pg_temp
as $nexus_bracket$
declare
  v_comp public.competitions%rowtype;
  v_teams uuid[];
  v_team_count integer;
  v_bracket_size integer:=1;
  v_round_count integer:=0;
  v_match_count integer;
  v_round integer;
  v_nodes integer;
  v_node_no integer;
  v_team_index integer;
  v_round_id uuid;
  v_node_id uuid;
  v_match_id uuid;
  v_matches integer:=0;
begin
  if not private.is_nexus_admin() then raise exception 'Solo administración puede generar el bracket.'; end if;
  select * into v_comp from public.competitions where id=p_competition_id for update;
  if not found then raise exception 'La competición no existe.'; end if;
  if v_comp.format<>'single_elimination' then raise exception 'La competición no usa eliminación directa.'; end if;
  if v_comp.status not in ('registration','upcoming') then raise exception 'La competición ya está iniciada.'; end if;
  if exists(select 1 from public.matches where competition_id=p_competition_id)
    or exists(select 1 from public.competition_bracket_nodes where competition_id=p_competition_id) then
    raise exception 'Ya existe un calendario o bracket para esta competición.';
  end if;
  select array_agg(team_id order by random()),count(*) into v_teams,v_team_count
  from public.competition_entries where competition_id=p_competition_id and status='registered';
  if coalesce(v_team_count,0)<v_comp.min_teams then raise exception 'No se alcanza el mínimo de clubes inscritos.'; end if;
  if v_comp.max_teams is not null and v_team_count>v_comp.max_teams then raise exception 'Se supera el máximo de clubes.'; end if;

  while v_bracket_size<v_team_count loop
    v_bracket_size:=v_bracket_size*2;
    v_round_count:=v_round_count+1;
  end loop;
  v_match_count:=v_team_count-(v_bracket_size/2);

  for v_round in 1..v_round_count loop
    insert into public.competition_rounds(competition_id,round_number,round_name,status,round_stage)
    values(p_competition_id,v_round,
      case when v_round=v_round_count then 'Final' else 'Eliminación directa · Ronda '||v_round end,
      'pending','knockout')
    returning id into v_round_id;
    v_nodes:=v_bracket_size/(2^v_round)::integer;
    for v_node_no in 1..v_nodes loop
      insert into public.competition_bracket_nodes(
        competition_id,round_id,round_number,match_number,status
      ) values(p_competition_id,v_round_id,v_round,v_node_no,'waiting');
    end loop;
  end loop;

  update public.competition_bracket_nodes n
  set next_node_id=n2.id,
      next_slot=case when mod(n.match_number,2)=1 then 'a' else 'b' end
  from public.competition_bracket_nodes n2
  where n.competition_id=p_competition_id
    and n2.competition_id=p_competition_id
    and n2.round_number=n.round_number+1
    and n2.match_number=((n.match_number+1)/2);

  for v_node_no in 1..(v_bracket_size/2) loop
    if v_node_no<=v_match_count then
      v_team_index:=(v_node_no*2)-1;
      update public.competition_bracket_nodes
      set team_a_id=v_teams[v_team_index],team_b_id=v_teams[v_team_index+1],status='scheduled'
      where competition_id=p_competition_id and round_number=1 and match_number=v_node_no
      returning id,round_id into v_node_id,v_round_id;
      insert into public.matches(season_id,home_team_id,away_team_id,status,competition_id,competition_round_id,match_number)
      values(v_comp.season_id,v_teams[v_team_index],v_teams[v_team_index+1],'scheduled',p_competition_id,v_round_id,1000+v_node_no)
      returning id into v_match_id;
      update public.competition_bracket_nodes set match_id=v_match_id where id=v_node_id;
      v_matches:=v_matches+1;
    else
      v_team_index:=v_team_count-(v_bracket_size/2)+v_node_no;
      update public.competition_bracket_nodes
      set team_a_id=v_teams[v_team_index],winner_team_id=v_teams[v_team_index],status='bye'
      where competition_id=p_competition_id and round_number=1 and match_number=v_node_no
      returning id into v_node_id;
      perform private.nexus_advance_bracket_node(v_node_id);
    end if;
  end loop;
  update public.competitions set status='active' where id=p_competition_id;
  select count(*)::integer into v_matches from public.matches where competition_id=p_competition_id;
  return v_matches;
end;
$nexus_bracket$;
revoke all on function public.nexus_generate_single_elimination_bracket(uuid) from public,anon;
grant execute on function public.nexus_generate_single_elimination_bracket(uuid) to authenticated;

create or replace function private.nexus_advance_bracket_node(p_node_id uuid)
returns void
language plpgsql
security definer
set search_path=public,private,pg_temp
as $nexus_advance$
declare
  v_node public.competition_bracket_nodes%rowtype;
  v_next public.competition_bracket_nodes%rowtype;
  v_match_id uuid;
begin
  select * into v_node from public.competition_bracket_nodes where id=p_node_id for update;
  if not found or v_node.winner_team_id is null then return; end if;
  if v_node.next_node_id is null then
    update public.competitions
      set champion_team_id=v_node.winner_team_id,status='finished',finished_at=coalesce(finished_at,now())
      where id=v_node.competition_id;
    return;
  end if;

  select * into v_next from public.competition_bracket_nodes where id=v_node.next_node_id for update;
  if not found then raise exception 'Siguiente nodo de bracket no encontrado.'; end if;
  if v_node.next_slot='a' then
    if v_next.team_a_id is not null and v_next.team_a_id<>v_node.winner_team_id then
      raise exception 'Conflicto de equipo en la plaza A del bracket.';
    end if;
    update public.competition_bracket_nodes set team_a_id=v_node.winner_team_id where id=v_next.id returning * into v_next;
  else
    if v_next.team_b_id is not null and v_next.team_b_id<>v_node.winner_team_id then
      raise exception 'Conflicto de equipo en la plaza B del bracket.';
    end if;
    update public.competition_bracket_nodes set team_b_id=v_node.winner_team_id where id=v_next.id returning * into v_next;
  end if;

  if v_next.team_a_id is not null and v_next.team_b_id is not null and v_next.match_id is null then
    insert into public.matches(
      season_id,home_team_id,away_team_id,status,competition_id,
      competition_round_id,match_number
    )
    select c.season_id,v_next.team_a_id,v_next.team_b_id,'scheduled',
      v_next.competition_id,v_next.round_id,
      (v_next.round_number*1000)+v_next.match_number
    from public.competitions c where c.id=v_next.competition_id
    returning id into v_match_id;
    update public.competition_bracket_nodes
      set match_id=v_match_id,status='scheduled'
      where id=v_next.id;
  end if;
end;
$nexus_advance$;

revoke all on function private.nexus_advance_bracket_node(uuid) from public,anon,authenticated;

comment on column public.matches.home_penalties is 'Penalty shootout score for knockout matches.';
comment on column public.matches.away_penalties is 'Penalty shootout score for knockout matches.';
