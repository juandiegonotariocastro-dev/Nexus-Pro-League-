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
 v_seed_order integer[]; v_seed_size integer; v_seed_a integer; v_seed_b integer;
begin
 if not private.is_nexus_admin() then raise exception 'Solo administración puede avanzar el torneo.'; end if;
 select * into v_comp from public.competitions where id=p_competition_id for update;
 if not found then raise exception 'Torneo no encontrado.'; end if;
 if v_comp.competition_type not in ('night_session','midnight_session') then raise exception 'No es un Relámpago Nexus.'; end if;

 if exists(select 1 from public.matches where competition_id=p_competition_id and status='finished' and competition_group_id is not null) then
   update public.competitions set status='active' where id=p_competition_id and status in ('upcoming','registration');
 end if;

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
       count(m.id) filter(where (m.home_goals>m.away_goals and m.home_team_id=e.team_id)
                         or (m.away_goals>m.home_goals and m.away_team_id=e.team_id))::int wins,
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

   v_seed_order:=array[1,2]; v_seed_size:=2;
   while v_seed_size < v_qual loop
     v_seed_order:=array(
       select val from (
         select s as val, (2* v_seed_size + 1 - s) as mirror, ord
         from unnest(v_seed_order) with ordinality as x(s,ord)
       ) q
       cross join lateral (values (q.val,q.ord*2-1),(q.mirror,q.ord*2)) z(val,seq)
       order by seq
     );
     v_seed_size:=v_seed_size*2;
   end loop;

   for v_i in 1..(v_qual/2) loop
     v_seed_a:=v_seed_order[(v_i*2)-1]; v_seed_b:=v_seed_order[v_i*2];
     insert into public.matches(season_id,home_team_id,away_team_id,status,competition_id,competition_round_id,match_number)
     select v_comp.season_id,a.team_id,b.team_id,'scheduled',p_competition_id,v_round_id,v_i
     from public.competition_qualifiers a
     join public.competition_qualifiers b on b.competition_id=a.competition_id
     where a.competition_id=p_competition_id and a.seed=v_seed_a and b.seed=v_seed_b;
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
 if coalesce(cardinality(v_winners),0)<2 or cardinality(v_winners)%2<>0 or array_position(v_winners,null) is not null then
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
revoke all on function public.nexus_advance_relampago(uuid) from public, anon;
grant execute on function public.nexus_advance_relampago(uuid) to authenticated;
