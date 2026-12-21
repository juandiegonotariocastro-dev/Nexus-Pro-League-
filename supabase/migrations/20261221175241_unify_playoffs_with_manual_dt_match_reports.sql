-- Bridge playoff_matches into the same DT-confirmed match workflow.
alter table public.matches
  add column if not exists playoff_match_id uuid
  references public.playoff_matches(id) on delete set null;

create unique index if not exists matches_playoff_match_id_uidx
  on public.matches(playoff_match_id)
  where playoff_match_id is not null;

create or replace function private.nexus_create_playoff_match_record()
returns trigger
language plpgsql
security definer
set search_path to 'pg_catalog','public','private'
as $function$
declare
  v_season_id uuid;
begin
  select season_id into v_season_id
  from public.league_playoffs where id=new.playoff_id;
  if v_season_id is null then
    raise exception 'No se encontró la serie de playoffs para el partido.';
  end if;

  insert into public.matches(
    season_id,home_team_id,away_team_id,status,playoff_match_id
  )
  values(
    v_season_id,new.home_team_id,new.away_team_id,'scheduled',new.id
  )
  on conflict (playoff_match_id) where playoff_match_id is not null do nothing;

  return new;
end;
$function$;

drop trigger if exists nexus_create_playoff_match_record on public.playoff_matches;
create trigger nexus_create_playoff_match_record
after insert on public.playoff_matches
for each row execute function private.nexus_create_playoff_match_record();

-- Backfill already generated playoff fixtures without touching their scores.
insert into public.matches(season_id,home_team_id,away_team_id,status,playoff_match_id)
select lp.season_id,pm.home_team_id,pm.away_team_id,
       case when pm.status='finished' then 'finished' else 'scheduled' end,
       pm.id
from public.playoff_matches pm
join public.league_playoffs lp on lp.id=pm.playoff_id
where not exists (
  select 1 from public.matches m where m.playoff_match_id=pm.id
);

-- Complete a playoff game after both team reports have been confirmed.
create or replace function private.nexus_complete_playoff_match(
  p_playoff_match_id uuid,
  p_home_goals integer,
  p_away_goals integer
) returns boolean
language plpgsql
security definer
set search_path to 'pg_catalog','public','private','pg_temp'
as $function$
declare
  v_pm public.playoff_matches%rowtype;
  v_po public.league_playoffs%rowtype;
  v_a_goals integer;
  v_b_goals integer;
  v_wins_a integer;
  v_wins_b integer;
  v_winner uuid;
  v_done integer;
  v_total integer;
  v_season uuid;
  v_a uuid;
  v_b uuid;
  v_ap integer;
  v_bp integer;
  v_pid uuid;
  v_q record;
  v_seeded uuid[]:='{}'::uuid[];
  v_i integer;
begin
  if p_home_goals is null or p_away_goals is null
     or p_home_goals<0 or p_away_goals<0 then
    raise exception 'Marcador de playoffs no válido.';
  end if;

  select * into v_pm
  from public.playoff_matches
  where id=p_playoff_match_id
  for update;
  if not found then raise exception 'Partido de playoffs inexistente.'; end if;

  select * into v_po
  from public.league_playoffs
  where id=v_pm.playoff_id
  for update;
  if v_po.status='finished' then
    raise exception 'La serie de playoffs ya terminó.';
  end if;
  if v_pm.status='finished' then
    raise exception 'Este partido de playoffs ya fue confirmado.';
  end if;
  if v_po.round_name='final' and p_home_goals=p_away_goals then
    raise exception 'Cada partido de la final BO3 debe tener ganador.';
  end if;

  update public.playoff_matches
  set home_goals=p_home_goals,away_goals=p_away_goals,status='finished'
  where id=p_playoff_match_id;

  v_season:=v_po.season_id;

  if v_po.round_name='final' then
    select
      count(*) filter(where
        (home_team_id=v_po.team_a_id and home_goals>away_goals)
        or (away_team_id=v_po.team_a_id and away_goals>home_goals)),
      count(*) filter(where
        (home_team_id=v_po.team_b_id and home_goals>away_goals)
        or (away_team_id=v_po.team_b_id and away_goals>home_goals))
    into v_wins_a,v_wins_b
    from public.playoff_matches
    where playoff_id=v_po.id and status='finished';

    if v_wins_a>=2 then
      v_winner:=v_po.team_a_id;
    elsif v_wins_b>=2 then
      v_winner:=v_po.team_b_id;
    end if;
  else
    select count(*) into v_done
    from public.playoff_matches
    where playoff_id=v_po.id and status='finished';

    if v_done=2 then
      select
        coalesce(sum(case when home_team_id=v_po.team_a_id then home_goals else away_goals end),0),
        coalesce(sum(case when home_team_id=v_po.team_b_id then home_goals else away_goals end),0)
      into v_a_goals,v_b_goals
      from public.playoff_matches
      where playoff_id=v_po.id;

      if v_a_goals>v_b_goals then
        v_winner:=v_po.team_a_id;
      elsif v_b_goals>v_a_goals then
        v_winner:=v_po.team_b_id;
      elsif v_po.team_a_position<v_po.team_b_position then
        v_winner:=v_po.team_a_id;
      else
        v_winner:=v_po.team_b_id;
      end if;
    end if;
  end if;

  if v_winner is null then return false; end if;

  update public.league_playoffs
  set winner_team_id=v_winner,status='finished'
  where id=v_po.id;

  if v_po.round_name='final' then return true; end if;

  select count(*) into v_done
  from public.league_playoffs
  where season_id=v_season and round_name=v_po.round_name and status='finished';
  select count(*) into v_total
  from public.league_playoffs
  where season_id=v_season and round_name=v_po.round_name;

  if v_done=v_total and v_po.round_name='quarterfinal' then
    for v_q in
      select winner_team_id
      from public.league_playoffs
      where season_id=v_season and round_name='quarterfinal'
      order by case team_a_position
        when 1 then 1 when 4 then 2 when 2 then 3 when 3 then 4 else 5 end
    loop
      v_seeded:=array_append(v_seeded,v_q.winner_team_id);
    end loop;

    for v_i in 1..2 loop
      select team_id,position into v_a,v_ap
      from public.league_standings
      where season_id=v_season and team_id=v_seeded[(v_i-1)*2+1];
      select team_id,position into v_b,v_bp
      from public.league_standings
      where season_id=v_season and team_id=v_seeded[(v_i-1)*2+2];

      insert into public.league_playoffs(
        season_id,round_name,team_a_id,team_b_id,
        team_a_position,team_b_position,status
      )
      values(v_season,'semifinal',v_a,v_b,v_ap,v_bp,'active')
      returning id into v_pid;

      insert into public.playoff_matches(
        playoff_id,match_number,home_team_id,away_team_id,status
      )
      values(v_pid,1,v_a,v_b,'pending'),(v_pid,2,v_b,v_a,'pending');
    end loop;

  elsif v_done=v_total and v_po.round_name='semifinal' then
    select winner_team_id,least(team_a_position,team_b_position) as seed
    into v_q
    from public.league_playoffs
    where season_id=v_season and round_name='semifinal'
    order by team_a_position limit 1;
    v_a:=v_q.winner_team_id;
    v_ap:=v_q.seed;

    select winner_team_id,least(team_a_position,team_b_position) as seed
    into v_q
    from public.league_playoffs
    where season_id=v_season and round_name='semifinal'
    order by team_a_position desc limit 1;
    v_b:=v_q.winner_team_id;
    v_bp:=v_q.seed;

    insert into public.league_playoffs(
      season_id,round_name,team_a_id,team_b_id,
      team_a_position,team_b_position,status
    )
    values(v_season,'final',v_a,v_b,v_ap,v_bp,'active')
    returning id into v_pid;

    insert into public.playoff_matches(
      playoff_id,match_number,home_team_id,away_team_id,status
    )
    values
      (v_pid,1,v_a,v_b,'pending'),
      (v_pid,2,v_b,v_a,'pending'),
      (v_pid,3,v_a,v_b,'pending');
  end if;

  return true;
end;
$function$;

-- The general match report workflow calls this helper only after both DTs agree.
create or replace function private.nexus_confirm_opponent_match_report(p_match_id uuid)
returns jsonb
language plpgsql
security definer
set search_path to 'pg_catalog','public','private','pg_temp'
as $function$
declare
  v_uid uuid:=auth.uid();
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
  if v_match.status='finished' then
    return jsonb_build_object('status','confirmed','message','El resultado ya estaba confirmado.');
  end if;

  select tm.team_id into v_team_id
  from public.team_members tm
  where tm.profile_id=v_uid
    and tm.membership_role in ('head_coach','co_coach')
    and tm.team_id in (v_match.home_team_id,v_match.away_team_id)
  limit 1;

  if v_team_id is null or not private.is_team_coach(v_team_id) then
    raise exception 'Solo el DT rival puede confirmar este reporte.';
  end if;

  v_opponent_id:=case when v_team_id=v_match.home_team_id
    then v_match.away_team_id else v_match.home_team_id end;

  select * into v_my_report from public.match_team_reports
  where match_id=p_match_id and team_id=v_team_id for update;
  if not found then raise exception 'Primero registra el reporte de tu propio equipo.'; end if;
  if v_my_report.status='disputed' then
    raise exception 'Tu acta está disputada. Corrígela y vuelve a enviarla antes de confirmar.';
  end if;

  select * into v_opponent_report from public.match_team_reports
  where match_id=p_match_id and team_id=v_opponent_id for update;
  if not found then raise exception 'El DT rival todavía no ha enviado su reporte.'; end if;
  if v_opponent_report.status='disputed' then
    raise exception 'El acta rival está disputada y debe corregirse antes de confirmarse.';
  end if;

  if v_my_report.goals_for<>v_opponent_report.goals_against
    or v_my_report.goals_against<>v_opponent_report.goals_for then
    raise exception 'Los marcadores no coinciden. Ambos DT deben revisar y corregir sus reportes.';
  end if;

  if v_opponent_report.status<>'confirmed' then
    update public.match_team_reports
    set status='confirmed',confirmed_by=v_uid,confirmed_at=now(),updated_at=now()
    where id=v_opponent_report.id;
  elsif v_opponent_report.confirmed_by is distinct from v_uid then
    raise exception 'Este reporte ya fue confirmado por el otro equipo.';
  end if;

  select count(*) into v_confirmed
  from public.match_team_reports
  where match_id=p_match_id and status='confirmed';

  if v_confirmed<2 then
    return jsonb_build_object(
      'status','awaiting_opponent',
      'message','Tu confirmación quedó guardada; falta que el otro DT confirme tu reporte.'
    );
  end if;

  select * into v_match from public.matches where id=p_match_id for update;
  select * into v_opponent_report from public.match_team_reports
  where match_id=p_match_id and team_id=v_match.home_team_id;
  select * into v_my_report from public.match_team_reports
  where match_id=p_match_id and team_id=v_match.away_team_id;

  if v_opponent_report.goals_for<>v_my_report.goals_against
    or v_opponent_report.goals_against<>v_my_report.goals_for then
    raise exception 'Los reportes dejaron de coincidir. No se puede publicar el resultado.';
  end if;

  update public.matches
  set home_goals=v_opponent_report.goals_for,
      away_goals=v_my_report.goals_for,
      status='finished',
      winner_team_id=case
        when v_opponent_report.goals_for>v_my_report.goals_for then v_match.home_team_id
        when v_my_report.goals_for>v_opponent_report.goals_for then v_match.away_team_id
        else null end
  where id=p_match_id;

  if v_match.playoff_match_id is not null then
    perform private.nexus_complete_playoff_match(
      v_match.playoff_match_id,
      v_opponent_report.goals_for,
      v_my_report.goals_for
    );
  end if;

  update public.league_fixtures set status='finished' where match_id=p_match_id;

  select coalesce(
    (select 'Jornada '||f.round_number::text
     from public.league_fixtures f where f.match_id=p_match_id limit 1),
    (select r.round_name from public.competition_rounds r
     where r.id=v_match.competition_round_id),
    (select case lp.round_name
      when 'quarterfinal' then 'Playoffs · Cuartos de final'
      when 'semifinal' then 'Playoffs · Semifinal'
      when 'final' then 'Playoffs · Final BO3'
      else 'Playoffs' end
     from public.playoff_matches pm
     join public.league_playoffs lp on lp.id=pm.playoff_id
     where pm.id=v_match.playoff_match_id),
    'Partido'
  ) into v_round_label;

  delete from public.player_match_stats where match_id=p_match_id;

  for v_report in
    select r.team_id,r.goals_against,r.player_stats,l.slots
    from public.match_team_reports r
    join public.match_team_lineups l
      on l.match_id=r.match_id and l.team_id=r.team_id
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
      )
      values(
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

  return jsonb_build_object(
    'status','confirmed',
    'home_goals',v_opponent_report.goals_for,
    'away_goals',v_my_report.goals_for
  );
end;
$function$;

-- Stop the admin-only score bypass. Every playoff score now comes from DT reports.
revoke all on function public.nexus_record_playoff_match(uuid,integer,integer)
  from public,anon,authenticated;
