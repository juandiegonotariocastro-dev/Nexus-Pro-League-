CREATE OR REPLACE FUNCTION public.nexus_advance_relampago(p_competition_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO 'public', 'private', 'pg_temp'
AS $function$
declare
 v_comp public.competitions%rowtype;
 v_group_rounds int; v_finished int; v_total int; v_team_count int;
 v_qual int; v_round public.competition_rounds%rowtype;
 v_next_round int; v_round_name text; v_round_id uuid;
 v_winners uuid[]; v_i int; v_match_count int; v_champion uuid;
 v_seed_order integer[]; v_seed_size integer; v_seed_a integer; v_seed_b integer;
begin
 if not private.is_nexus_admin() and not exists (
   select 1 from public.competition_entries e
   where e.competition_id=p_competition_id
     and e.status='confirmed'
     and private.is_team_coach(e.team_id)
 ) then raise exception 'Solo administración o el DT de un equipo participante puede avanzar el torneo.'; end if;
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
       select z.val from (
         select s as val, (2* v_seed_size + 1 - s) as mirror, ord
         from unnest(v_seed_order) with ordinality as x(s,ord)
       ) q
       cross join lateral (values (q.val,q.ord*2-1),(q.mirror,q.ord*2)) z(val,seq)
       order by z.seq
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
end $function$
;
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
CREATE OR REPLACE FUNCTION private.nexus_confirm_opponent_match_report(p_match_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'private'
AS $function$
declare
  v_uid uuid := auth.uid();
  v_match public.matches%rowtype;
  v_team_id uuid;
  v_opponent_id uuid;
  v_my_report public.match_team_reports%rowtype;
  v_opponent_report public.match_team_reports%rowtype;
  v_report record;
  v_round_label text;
  v_confirmed integer;
  v_player record;
begin
  if v_uid is null then raise exception 'Debes iniciar sesión.'; end if;
  select * into v_match from public.matches where id=p_match_id for update;
  if not found then raise exception 'Partido no encontrado.'; end if;
  if v_match.status='finished' then return jsonb_build_object('status','confirmed','message','El resultado ya estaba confirmado.'); end if;
  select tm.team_id into v_team_id
  from public.team_members tm
  where tm.profile_id=v_uid
    and tm.membership_role in ('head_coach','co_coach')
    and tm.team_id in (v_match.home_team_id,v_match.away_team_id)
  limit 1;
  if v_team_id is null or not private.is_team_coach(v_team_id) then raise exception 'Solo el DT rival puede confirmar este reporte.'; end if;
  v_opponent_id := case when v_team_id=v_match.home_team_id then v_match.away_team_id else v_match.home_team_id end;

  select * into v_my_report from public.match_team_reports
  where match_id=p_match_id and team_id=v_team_id for update;
  if not found then raise exception 'Primero registra el reporte de tu propio equipo.'; end if;
  select * into v_opponent_report from public.match_team_reports
  where match_id=p_match_id and team_id=v_opponent_id for update;
  if not found then raise exception 'El DT rival todavía no ha enviado su reporte.'; end if;
  if v_my_report.goals_for<>v_opponent_report.goals_against or v_my_report.goals_against<>v_opponent_report.goals_for then
    raise exception 'Los marcadores no coinciden. Ambos DT deben revisar y corregir sus reportes.';
  end if;
  if v_opponent_report.status<>'confirmed' then
    update public.match_team_reports
    set status='confirmed',confirmed_by=v_uid,confirmed_at=now(),updated_at=now()
    where id=v_opponent_report.id;
  elsif v_opponent_report.confirmed_by is distinct from v_uid then
    raise exception 'Este reporte ya fue confirmado por el otro equipo.';
  end if;

  select count(*) into v_confirmed from public.match_team_reports
  where match_id=p_match_id and status='confirmed';
  if v_confirmed<2 then
    return jsonb_build_object('status','awaiting_opponent','message','Tu confirmación quedó guardada; falta que el otro DT confirme tu reporte.');
  end if;

  select * into v_match from public.matches where id=p_match_id for update;
  select * into v_opponent_report from public.match_team_reports
  where match_id=p_match_id and team_id=v_match.home_team_id;
  select * into v_my_report from public.match_team_reports
  where match_id=p_match_id and team_id=v_match.away_team_id;
  if v_opponent_report.goals_for<>v_my_report.goals_against or v_opponent_report.goals_against<>v_my_report.goals_for then
    raise exception 'Los reportes dejaron de coincidir. No se puede publicar el resultado.';
  end if;

  update public.matches
  set home_goals=v_opponent_report.goals_for,
      away_goals=v_my_report.goals_for,
      status='finished',
      winner_team_id=case when v_opponent_report.goals_for>v_my_report.goals_for then v_match.home_team_id
                          when v_my_report.goals_for>v_opponent_report.goals_for then v_match.away_team_id
                          else null end
  where id=p_match_id;

  update public.league_fixtures set status='finished' where match_id=p_match_id;

  select coalesce(
    (select 'Jornada '||f.round_number::text from public.league_fixtures f where f.match_id=p_match_id limit 1),
    (select r.round_name from public.competition_rounds r where r.id=v_match.competition_round_id),
    'Partido'
  ) into v_round_label;

  delete from public.player_match_stats where match_id=p_match_id;

  for v_report in
    select r.team_id,r.goals_against,r.player_stats,l.slots
    from public.match_team_reports r
    join public.match_team_lineups l on l.match_id=r.match_id and l.team_id=r.team_id
    where r.match_id=p_match_id and r.status='confirmed'
  loop
    for v_player in
      select
        (s->>'player_id')::uuid as player_id,
        upper(coalesce(s->>'position_code','')) as position_code,
        coalesce((s->>'played')::boolean,true) as played,
        coalesce(ps.goals,0) as goals,
        coalesce(ps.assists,0) as assists,
        coalesce(ps.red_cards,0) as red_cards,
        coalesce(ps.mvp,false) as mvp
      from jsonb_array_elements(v_report.slots) s
      left join lateral (
        select x.goals,x.assists,x.red_cards,x.mvp
        from jsonb_to_recordset(v_report.player_stats)
          as x(player_id uuid,goals integer,assists integer,red_cards integer,mvp boolean)
        where x.player_id=(s->>'player_id')::uuid
        limit 1
      ) ps on true
      where coalesce((s->>'played')::boolean,true)
    loop
      insert into public.player_match_stats(
        match_id,player_id,goals,assists,mvp,clean_sheets_gk,clean_sheets_def,
        source,season_id,round_label,red_cards,match_played_at
      ) values (
        p_match_id,v_player.player_id,v_player.goals,v_player.assists,v_player.mvp,
        case when v_report.goals_against=0 and v_player.position_code in ('PO','GK') then 1 else 0 end,
        case when v_report.goals_against=0 and v_player.position_code in ('DFC','LI','LD','CB','LB','RB','DEF') then 1 else 0 end,
        'manual',v_match.season_id,v_round_label,v_player.red_cards,coalesce(v_match.match_date,now())
      )
      on conflict(match_id,player_id) do update set
        goals=excluded.goals,assists=excluded.assists,mvp=excluded.mvp,
        clean_sheets_gk=excluded.clean_sheets_gk,clean_sheets_def=excluded.clean_sheets_def,
        source='manual',season_id=excluded.season_id,round_label=excluded.round_label,
        red_cards=excluded.red_cards,match_played_at=excluded.match_played_at;

      if v_player.red_cards>0 then
        update public.profiles
        set red_card_ban=greatest(1,red_card_ban),
            red_card_reason='Tarjeta roja registrada manualmente en NEXUS · '||v_round_label,
            red_card_date=coalesce(v_match.match_date,now()),
            red_card_source='manual',
            red_card_match_id=p_match_id::text
        where id=v_player.player_id;
      end if;
    end loop;
  end loop;

  if v_match.season_id is not null then
    perform public.refresh_league_standings(v_match.season_id);
  end if;
  if v_match.competition_id is not null and exists (
    select 1 from public.competitions c
    where c.id=v_match.competition_id
      and c.competition_type in ('night_session','midnight_session')
  ) then
    begin
      perform public.nexus_advance_relampago(v_match.competition_id);
    exception when others then
      raise warning 'No se pudo avanzar automáticamente el Relámpago: %',sqlerrm;
    end;
  end if;
  return jsonb_build_object('status','confirmed','home_goals',v_opponent_report.goals_for,'away_goals',v_my_report.goals_for);
end;
$function$
;
revoke all on function public.nexus_advance_relampago(uuid) from public, anon, authenticated;
