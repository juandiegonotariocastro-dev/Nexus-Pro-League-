create or replace function public.nexus_create_relampago(
 p_name text,p_type text,p_season_id uuid,p_team_ids uuid[],
 p_start_date timestamp with time zone default null
) returns uuid
language plpgsql
set search_path to 'public','private','pg_temp'
as $function$
declare
 v_comp uuid; v_n int; v_r int; v_j int;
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
 if exists(select 1 from public.competitions where competition_type=p_type and season_id=p_season_id and status in ('upcoming','registration','active')) then
   raise exception 'Ya existe un torneo de este tipo abierto en esta temporada.';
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

 -- Important: initialize once. Rebuilding this array each jornada repeats the same fixtures.
 v_arr := v_team_arr;
 for v_r in 1..3 loop
   insert into public.competition_rounds(competition_id,round_number,round_name,status,round_stage)
   values(v_comp,v_r,'Jornada '||v_r,'pending','group')
   returning id into v_round_id;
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
end;
$function$;
