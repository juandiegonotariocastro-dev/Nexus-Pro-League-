-- Generate real round-robin calendars for global competitions using existing tables.
create or replace function public.nexus_generate_global_competition_schedule(p_competition_id uuid)
returns integer
language plpgsql
security definer
set search_path = public, private, pg_temp
as $$
declare
  v_comp public.competitions%rowtype;
  v_all_teams uuid[];
  v_group_teams uuid[];
  v_group_id uuid;
  v_round_id uuid;
  v_group_count integer := 0;
  v_group_size integer;
  v_group_start integer;
  v_n integer;
  v_round integer;
  v_i integer;
  v_match_no integer := 0;
  v_home uuid;
  v_away uuid;
  v_name text;
begin
  if not private.is_nexus_admin() then
    raise exception 'Solo administración puede generar calendarios.';
  end if;

  select * into v_comp
  from public.competitions
  where id=p_competition_id
  for update;
  if not found then raise exception 'La competición no existe.'; end if;
  if v_comp.status not in ('registration','upcoming') then
    raise exception 'La competición ya no está en fase de registro.';
  end if;
  if v_comp.format not in ('league','round_robin','groups') then
    raise exception 'Este formato necesita un generador de calendario específico y aún no está habilitado.';
  end if;
  if exists(select 1 from public.matches where competition_id=p_competition_id) then
    raise exception 'Esta competición ya tiene partidos; no se generará un calendario duplicado.';
  end if;

  select array_agg(team_id order by random()) into v_all_teams
  from public.competition_entries
  where competition_id=p_competition_id and status='registered';
  if coalesce(cardinality(v_all_teams),0) < v_comp.min_teams then
    raise exception 'La competición no alcanza el mínimo de equipos registrados.';
  end if;
  if v_comp.max_teams is not null and cardinality(v_all_teams)>v_comp.max_teams then
    raise exception 'La competición supera el máximo de equipos permitido.';
  end if;

  if v_comp.format in ('league','round_robin') then
    insert into public.competition_groups(competition_id,group_name)
    values(p_competition_id,'Clasificación general')
    returning id into v_group_id;
    v_group_teams:=v_all_teams;
    insert into public.competition_group_teams(group_id,team_id)
    select v_group_id, unnest(v_group_teams);
    v_group_count:=1;
    v_group_start:=1;
    v_group_size:=cardinality(v_group_teams);
  else
    v_group_start:=1;
    while v_group_start <= cardinality(v_all_teams) loop
      v_group_count:=v_group_count+1;
      v_group_teams:=v_all_teams[v_group_start:least(v_group_start+3,cardinality(v_all_teams))];
      insert into public.competition_groups(competition_id,group_name)
      values(p_competition_id,'Grupo '||v_group_count)
      returning id into v_group_id;
      insert into public.competition_group_teams(group_id,team_id)
      select v_group_id, unnest(v_group_teams);
      v_group_size:=cardinality(v_group_teams);

      if v_group_size >= 2 then
        v_n:=v_group_size;
        if mod(v_n,2)=1 then v_group_teams:=array_append(v_group_teams,null);v_n:=v_n+1;end if;
        for v_round in 1..(v_n-1) loop
          insert into public.competition_rounds(competition_id,round_number,round_name,status,round_stage)
          values(p_competition_id,v_round,'Grupo '||v_group_count||' · Jornada '||v_round,'pending','group')
          returning id into v_round_id;
          for v_i in 1..(v_n/2) loop
            v_home:=v_group_teams[v_i];
            v_away:=v_group_teams[v_n-v_i+1];
            if v_home is not null and v_away is not null then
              v_match_no:=v_match_no+1;
              insert into public.matches(
                season_id,home_team_id,away_team_id,status,competition_id,
                competition_group_id,competition_round_id,match_number
              ) values(
                v_comp.season_id,v_home,v_away,'scheduled',p_competition_id,
                v_group_id,v_round_id,v_match_no
              );
            end if;
          end loop;
          v_group_teams:=array[v_group_teams[1],v_group_teams[v_n]] || v_group_teams[2:v_n-1];
        end loop;
      end if;
      v_group_start:=v_group_start+4;
    end loop;
    update public.competitions set status='active' where id=p_competition_id;
    return v_match_no;
  end if;

  v_n:=cardinality(v_group_teams);
  if mod(v_n,2)=1 then v_group_teams:=array_append(v_group_teams,null);v_n:=v_n+1;end if;
  for v_round in 1..(v_n-1) loop
    insert into public.competition_rounds(competition_id,round_number,round_name,status,round_stage)
    values(p_competition_id,v_round,'Jornada '||v_round,'pending','group')
    returning id into v_round_id;
    for v_i in 1..(v_n/2) loop
      v_home:=v_group_teams[v_i];
      v_away:=v_group_teams[v_n-v_i+1];
      if v_home is not null and v_away is not null then
        v_match_no:=v_match_no+1;
        insert into public.matches(
          season_id,home_team_id,away_team_id,status,competition_id,
          competition_group_id,competition_round_id,match_number
        ) values(
          v_comp.season_id,v_home,v_away,'scheduled',p_competition_id,
          v_group_id,v_round_id,v_match_no
        );
      end if;
    end loop;
    v_group_teams:=array[v_group_teams[1],v_group_teams[v_n]] || v_group_teams[2:v_n-1];
  end loop;

  update public.competitions set status='active' where id=p_competition_id;
  return v_match_no;
end;
$$;

revoke all on function public.nexus_generate_global_competition_schedule(uuid) from public, anon;
grant execute on function public.nexus_generate_global_competition_schedule(uuid) to authenticated;
