-- Restrict official league schedules and Relampago registrations to approved teams.
-- Keeps pending/rejected/suspended teams out of competitive brackets.

CREATE OR REPLACE FUNCTION public.nexus_generate_league_fixtures(p_season_id uuid)
 RETURNS integer
 LANGUAGE plpgsql
 SET search_path TO 'pg_catalog', 'public', 'private'
AS $function$
declare
  v_team_ids uuid[];
  v_n integer;
  v_round integer;
  v_i integer;
  v_pos_a integer;
  v_pos_b integer;
  v_team_a uuid;
  v_team_b uuid;
  v_home uuid;
  v_away uuid;
  v_fixture_id uuid;
  v_match_id uuid;
  v_count integer := 0;
begin
  if auth.uid() is null or not private.is_nexus_admin() then
    raise exception 'Solo el administrador de NEXUS puede generar el calendario.';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(p_season_id::text, 9842));
  perform 1 from public.seasons s where s.id=p_season_id for update;
  if not found then raise exception 'La temporada indicada no existe.'; end if;
  if exists(select 1 from public.league_fixtures f where f.season_id=p_season_id) then
    raise exception 'Esta temporada ya tiene calendario. No se duplicará ni sobrescribirá.';
  end if;

  select coalesce(array_agg(t.id order by t.id), array[]::uuid[])
    into v_team_ids from public.teams t where t.approval_status='approved';
  v_n := cardinality(v_team_ids);
  if v_n < 2 then raise exception 'Se necesitan al menos dos equipos para generar el calendario.'; end if;
  if mod(v_n,2)=1 then
    v_team_ids := array_append(v_team_ids, null::uuid);
    v_n := v_n+1;
  end if;

  -- Circle-method round robin: every team plays at most once per round.
  for v_round in 0..(v_n-2) loop
    for v_i in 0..((v_n/2)-1) loop
      v_pos_a := v_i;
      v_pos_b := v_n-1-v_i;
      if v_pos_a=0 then
        v_team_a := v_team_ids[1];
      else
        v_team_a := v_team_ids[((v_pos_a-1+v_round) % (v_n-1))+2];
      end if;
      if v_pos_b=0 then
        v_team_b := v_team_ids[1];
      else
        v_team_b := v_team_ids[((v_pos_b-1+v_round) % (v_n-1))+2];
      end if;
      if v_team_a is not null and v_team_b is not null then
        if mod(v_round+v_i,2)=0 then v_home:=v_team_a;v_away:=v_team_b;
        else v_home:=v_team_b;v_away:=v_team_a; end if;

        insert into public.league_fixtures(season_id,home_team_id,away_team_id,leg,round_number,status)
        values(p_season_id,v_home,v_away,1,v_round+1,'pending')
        returning id into v_fixture_id;
        insert into public.matches(season_id,home_team_id,away_team_id,home_goals,away_goals,status)
        values(p_season_id,v_home,v_away,0,0,'scheduled')
        returning id into v_match_id;
        update public.league_fixtures set match_id=v_match_id where id=v_fixture_id;
        v_count:=v_count+1;

        insert into public.league_fixtures(season_id,home_team_id,away_team_id,leg,round_number,status)
        values(p_season_id,v_away,v_home,2,v_round+1+(v_n-1), 'pending')
        returning id into v_fixture_id;
        insert into public.matches(season_id,home_team_id,away_team_id,home_goals,away_goals,status)
        values(p_season_id,v_away,v_home,0,0,'scheduled')
        returning id into v_match_id;
        update public.league_fixtures set match_id=v_match_id where id=v_fixture_id;
        v_count:=v_count+1;
      end if;
    end loop;
  end loop;
  return v_count;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.nexus_create_relampago(p_name text, p_type text, p_season_id uuid, p_team_ids uuid[], p_start_date timestamp with time zone DEFAULT NULL::timestamp with time zone)
 RETURNS uuid
 LANGUAGE plpgsql
 SET search_path TO 'public', 'private', 'pg_temp'
AS $function$
declare
 v_comp uuid; v_n int; v_i int; v_r int; v_j int;
 v_group uuid; v_round_id uuid; v_arr uuid[]; v_team_arr uuid[];
 v_first uuid; v_tmp uuid; v_home uuid; v_away uuid;
begin
 if not private.is_nexus_admin() then raise exception 'Solo administración puede crear torneos.'; end if;
 if p_type not in ('night_session','midnight_session') then raise exception 'Tipo de Relámpago no válido.'; end if;
 if coalesce(length(trim(p_name)),0)=0 then raise exception 'El torneo necesita nombre.'; end if;
 if not exists(select 1 from public.seasons where id=p_season_id) then raise exception 'Temporada inexistente.'; end if;
 select count(distinct x) into v_n from unnest(coalesce(p_team_ids,'{}'::uuid[])) x where x is not null;
 if v_n<8 then raise exception 'Se requieren al menos ocho equipos para este formato.'; end if;
 if exists(select 1 from unnest(p_team_ids) x left join public.teams t on t.id=x where t.id is null) then raise exception 'La selección contiene equipos inexistentes.'; end if;
 if exists(select 1 from unnest(p_team_ids) x join public.teams t on t.id=x where t.approval_status<>'approved') then raise exception 'Solo se pueden inscribir equipos aprobados por NEXUS.'; end if;
 if v_n%2<>0 then raise exception 'Para que todos jueguen exactamente tres partidos, el total de equipos debe ser par.'; end if;
 if exists (
   select 1 from public.competitions
   where competition_type=p_type and season_id=p_season_id
     and status in ('upcoming','registration','active')
 ) then raise exception 'Ya existe un torneo de este tipo abierto en esta temporada.';
 end if;

 select array_agg(x order by random()) into v_team_arr
 from (select distinct unnest(p_team_ids) x) q;

 insert into public.competitions(name,competition_type,game_version,format,group_matches,status,random_draw,season_id,start_date)
 values(trim(p_name),p_type,'FC 27','single_group',3,'upcoming',true,p_season_id,coalesce(p_start_date,now()))
 returning id into v_comp;

 insert into public.competition_entries(competition_id,team_id,status)
 select v_comp,x,'confirmed' from (select distinct unnest(p_team_ids) x) q;

 insert into public.competition_groups(competition_id,group_name)
 values(v_comp,'Grupo Único') returning id into v_group;

 insert into public.competition_group_teams(group_id,team_id)
 select v_group,x from unnest(v_team_arr) x;

 for v_r in 1..3 loop
   insert into public.competition_rounds(competition_id,round_number,round_name,status,round_stage)
   values(v_comp,v_r,'Jornada '||v_r,'pending','group')
   returning id into v_round_id;

   select array_agg(team_id order by md5(team_id::text||v_comp::text))
   into v_arr from public.competition_group_teams where group_id=v_group;

   for v_j in 1..(v_n/2) loop
     v_home:=v_arr[v_j]; v_away:=v_arr[v_n-v_j+1];
     insert into public.matches(season_id,home_team_id,away_team_id,status,competition_id,competition_group_id,competition_round_id,match_number)
     values(p_season_id,v_home,v_away,'scheduled',v_comp,v_group,v_round_id,v_j);
   end loop;

   v_first:=v_arr[1]; v_tmp:=v_arr[v_n];
   for v_j in reverse v_n..3 loop v_arr[v_j]:=v_arr[v_j-1]; end loop;
   v_arr[2]:=v_tmp; v_arr[1]:=v_first;
 end loop;
 return v_comp;
end $function$
;
