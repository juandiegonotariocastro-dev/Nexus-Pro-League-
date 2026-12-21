alter table public.competitions
  add column if not exists qualifying_count integer,
  add column if not exists bracket_size integer,
  add column if not exists champion_team_id uuid references public.teams(id);

alter table public.competition_rounds
  add column if not exists round_stage text not null default 'group';

alter table public.matches
  add column if not exists match_number integer,
  add column if not exists winner_team_id uuid references public.teams(id);

create table if not exists public.competition_qualifiers (
  id uuid primary key default gen_random_uuid(),
  competition_id uuid not null references public.competitions(id) on delete cascade,
  team_id uuid not null references public.teams(id) on delete cascade,
  seed integer not null,
  played integer not null default 0,
  wins integer not null default 0,
  draws integer not null default 0,
  losses integer not null default 0,
  goals_for integer not null default 0,
  goals_against integer not null default 0,
  points integer not null default 0,
  created_at timestamptz not null default now(),
  unique (competition_id, team_id),
  unique (competition_id, seed)
);
alter table public.competition_qualifiers enable row level security;
drop policy if exists competition_qualifiers_public_read on public.competition_qualifiers;
create policy competition_qualifiers_public_read on public.competition_qualifiers
for select to anon, authenticated using (true);
drop policy if exists competition_qualifiers_admin_write on public.competition_qualifiers;
create policy competition_qualifiers_admin_write on public.competition_qualifiers
for all to authenticated using (private.is_nexus_admin()) with check (private.is_nexus_admin());
grant select on public.competition_qualifiers to anon, authenticated;
grant insert, update, delete on public.competition_qualifiers to authenticated;

create index if not exists competition_qualifiers_competition_seed_idx
  on public.competition_qualifiers(competition_id, seed);
create index if not exists matches_competition_round_match_number_idx
  on public.matches(competition_id, competition_round_id, match_number);

create or replace function public.nexus_create_relampago(
 p_name text, p_type text, p_season_id uuid, p_team_ids uuid[],
 p_start_date timestamptz default null
) returns uuid
language plpgsql
set search_path = public, private, pg_temp
as $$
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
end $$;

create or replace function public.nexus_advance_relampago(p_competition_id uuid)
returns jsonb
language plpgsql
set search_path = public, private, pg_temp
as $$
declare
 v_comp public.competitions%rowtype;
 v_group_rounds int; v_finished int; v_total int; v_team_count int;
 v_qual int; v_round public.competition_rounds%rowtype;
 v_next_round int; v_round_name text; v_round_id uuid;
 v_winners uuid[]; v_i int; v_match_count int; v_champion uuid;
begin
 if not private.is_nexus_admin() then raise exception 'Solo administración puede avanzar el torneo.'; end if;
 select * into v_comp from public.competitions where id=p_competition_id for update;
 if not found then raise exception 'Torneo no encontrado.'; end if;
 if v_comp.competition_type not in ('night_session','midnight_session') then raise exception 'No es un Relámpago Nexus.'; end if;

 select count(*) into v_group_rounds from public.competition_rounds
 where competition_id=p_competition_id and round_stage='group';
 select count(*) into v_finished from public.competition_rounds
 where competition_id=p_competition_id and round_stage='group' and status='finished';
 if v_finished < v_group_rounds then
   select count(*) into v_total from public.matches m
   join public.competition_rounds r on r.id=m.competition_round_id
   where r.competition_id=p_competition_id and r.round_stage='group' and m.status<>'finished';
   if v_total>0 then return jsonb_build_object('status','group_in_progress','pending_matches',v_total); end if;
   update public.competition_rounds set status='finished'
   where competition_id=p_competition_id and round_stage='group';
 end if;

 if not exists(select 1 from public.competition_qualifiers where competition_id=p_competition_id) then
   select count(*) into v_team_count from public.competition_entries
   where competition_id=p_competition_id and status='confirmed';
   v_qual:=case when v_team_count between 8 and 15 then 8
                when v_team_count between 16 and 31 then 16
                when v_team_count>=32 then 32 else 0 end;
   if v_qual=0 then raise exception 'No hay suficientes equipos para clasificar.'; end if;

   with stats as (
     select e.team_id,
       count(m.id)::int pj,
       count(m.id) filter(where m.home_goals>m.away_goals and m.home_team_id=e.team_id
                         or m.away_goals>m.home_goals and m.away_team_id=e.team_id)::int wins,
       count(m.id) filter(where m.home_goals=m.away_goals)::int draws,
       coalesce(sum(case when m.home_team_id=e.team_id then m.home_goals else m.away_goals end),0)::int gf,
       coalesce(sum(case when m.home_team_id=e.team_id then m.away_goals else m.home_goals end),0)::int ga,
       coalesce(sum(case when m.home_goals=m.away_goals then 1
         when (m.home_team_id=e.team_id and m.home_goals>m.away_goals)
           or (m.away_team_id=e.team_id and m.away_goals>m.home_goals) then 3 else 0 end),0)::int pts
     from public.competition_entries e
     left join public.matches m on m.competition_id=e.competition_id
       and m.competition_group_id is not null and m.status='finished'
       and (m.home_team_id=e.team_id or m.away_team_id=e.team_id)
     where e.competition_id=p_competition_id and e.status='confirmed'
     group by e.team_id
   ), ranked as (
     select s.*, row_number() over(order by pts desc,(gf-ga) desc,gf desc,wins desc,
       (select t.name from public.teams t where t.id=s.team_id) asc) seed
     from stats s
   )
   insert into public.competition_qualifiers(competition_id,team_id,seed,played,wins,draws,losses,goals_for,goals_against,points)
   select p_competition_id,team_id,seed,pj,wins,draws,pj-wins-draws,gf,ga,pts
   from ranked where seed<=v_qual;

   update public.competitions set qualifying_count=v_qual,bracket_size=v_qual,status='active'
   where id=p_competition_id;

   v_round_name:=case v_qual when 8 then 'Cuartos de final' when 16 then 'Octavos de final' else 'Dieciseisavos de final' end;
   insert into public.competition_rounds(competition_id,round_number,round_name,status,round_stage)
   values(p_competition_id,4,v_round_name,'pending','knockout') returning id into v_round_id;

   select count(*) into v_match_count from public.competition_qualifiers where competition_id=p_competition_id;
   for v_i in 1..(v_match_count/2) loop
     insert into public.matches(season_id,home_team_id,away_team_id,status,competition_id,competition_round_id,match_number)
     select v_comp.season_id,a.team_id,b.team_id,'scheduled',p_competition_id,v_round_id,v_i
     from public.competition_qualifiers a
     join public.competition_qualifiers b on b.competition_id=a.competition_id
     where a.competition_id=p_competition_id and a.seed=v_i and b.seed=v_match_count+1-v_i;
   end loop;
   return jsonb_build_object('status','knockout_created','qualified',v_qual,'round',v_round_name);
 end if;

 select * into v_round from public.competition_rounds
 where competition_id=p_competition_id and round_stage='knockout'
 order by round_number desc limit 1;
 if not found then raise exception 'No se encontró la ronda eliminatoria.'; end if;

 select count(*) into v_total from public.matches
 where competition_id=p_competition_id and competition_round_id=v_round.id and status<>'finished';
 if v_total>0 then return jsonb_build_object('status','knockout_in_progress','pending_matches',v_total); end if;

 select array_agg(winner_team_id order by match_number) into v_winners
 from public.matches where competition_id=p_competition_id and competition_round_id=v_round.id;
 if coalesce(cardinality(v_winners),0)=1 then
   v_champion:=v_winners[1];
   update public.competitions set champion_team_id=v_champion,status='finished' where id=p_competition_id;
   update public.competition_rounds set status='finished' where id=v_round.id;
   return jsonb_build_object('status','champion', 'champion_team_id',v_champion);
 end if;
 if coalesce(cardinality(v_winners),0)<2 or cardinality(v_winners)%2<>0 then
   raise exception 'La ronda no tiene ganadores válidos para avanzar.';
 end if;

 update public.competition_rounds set status='finished' where id=v_round.id;
 v_next_round:=v_round.round_number+1;
 v_round_name:=case cardinality(v_winners)/2
   when 8 then 'Octavos de final'
   when 4 then 'Cuartos de final'
   when 2 then 'Semifinal'
   when 1 then 'Final'
   else 'Ronda eliminatoria' end;
 insert into public.competition_rounds(competition_id,round_number,round_name,status,round_stage)
 values(p_competition_id,v_next_round,v_round_name,'pending','knockout') returning id into v_round_id;
 for v_i in 1..(cardinality(v_winners)/2) loop
   insert into public.matches(season_id,home_team_id,away_team_id,status,competition_id,competition_round_id,match_number)
   values(v_comp.season_id,v_winners[(v_i*2)-1],v_winners[v_i*2],'scheduled',p_competition_id,v_round_id,v_i);
 end loop;
 return jsonb_build_object('status','next_round_created','round',v_round_name,'teams',cardinality(v_winners));
end $$;

revoke all on function public.nexus_create_relampago(text,text,uuid,uuid[],timestamptz) from public, anon;
grant execute on function public.nexus_create_relampago(text,text,uuid,uuid[],timestamptz) to authenticated;
revoke all on function public.nexus_advance_relampago(uuid) from public, anon;
grant execute on function public.nexus_advance_relampago(uuid) to authenticated;
