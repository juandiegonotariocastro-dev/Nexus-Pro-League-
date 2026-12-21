create table if not exists public.match_team_lineups (
  id uuid primary key default gen_random_uuid(),
  match_id uuid not null references public.matches(id) on delete cascade,
  team_id uuid not null references public.teams(id) on delete cascade,
  submitted_by uuid not null references public.profiles(id),
  formation_name text not null,
  slots jsonb not null default '[]'::jsonb check (jsonb_typeof(slots) = 'array'),
  updated_at timestamptz not null default now(),
  unique (match_id, team_id)
);

create table if not exists public.match_team_reports (
  id uuid primary key default gen_random_uuid(),
  match_id uuid not null references public.matches(id) on delete cascade,
  team_id uuid not null references public.teams(id) on delete cascade,
  reported_by uuid not null references public.profiles(id),
  goals_for integer not null check (goals_for between 0 and 99),
  goals_against integer not null check (goals_against between 0 and 99),
  player_stats jsonb not null default '[]'::jsonb check (jsonb_typeof(player_stats) = 'array'),
  status text not null default 'submitted' check (status in ('submitted','confirmed','disputed')),
  confirmed_by uuid references public.profiles(id),
  confirmed_at timestamptz,
  disputed_reason text,
  submitted_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (match_id, team_id)
);

create index if not exists match_team_lineups_match_idx on public.match_team_lineups(match_id);
create index if not exists match_team_reports_match_idx on public.match_team_reports(match_id);

alter table public.match_team_lineups enable row level security;
alter table public.match_team_reports enable row level security;

drop policy if exists match_team_lineups_public_read on public.match_team_lineups;
create policy match_team_lineups_public_read on public.match_team_lineups
  for select to anon, authenticated using (true);

drop policy if exists match_team_reports_public_read on public.match_team_reports;
create policy match_team_reports_public_read on public.match_team_reports
  for select to anon, authenticated using (true);

grant select on public.match_team_lineups, public.match_team_reports to anon, authenticated;
revoke insert, update, delete on public.match_team_lineups, public.match_team_reports from anon, authenticated;

create or replace function public.nexus_save_match_lineup(
  p_match_id uuid,
  p_formation_name text,
  p_slots jsonb
) returns uuid
language plpgsql
security definer
set search_path to 'pg_catalog', 'public', 'private'
as $function$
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
$function$;

create or replace function public.nexus_submit_team_match_report(
  p_match_id uuid,
  p_goals_for integer,
  p_goals_against integer,
  p_player_stats jsonb default '[]'::jsonb
) returns uuid
language plpgsql
security definer
set search_path to 'pg_catalog', 'public', 'private'
as $function$
declare
  v_uid uuid := auth.uid();
  v_match public.matches%rowtype;
  v_team_id uuid;
  v_lineup public.match_team_lineups%rowtype;
  v_id uuid;
begin
  if v_uid is null then raise exception 'Debes iniciar sesión.'; end if;
  if p_goals_for is null or p_goals_against is null or p_goals_for not between 0 and 99 or p_goals_against not between 0 and 99 then
    raise exception 'El marcador debe estar entre 0 y 99.';
  end if;
  if jsonb_typeof(coalesce(p_player_stats,'[]'::jsonb)) <> 'array' then raise exception 'Las estadísticas deben ser una lista.'; end if;
  select * into v_match from public.matches where id=p_match_id for update;
  if not found then raise exception 'Partido no encontrado.'; end if;
  if v_match.status='finished' then raise exception 'El resultado ya está confirmado.'; end if;
  select tm.team_id into v_team_id
  from public.team_members tm
  where tm.profile_id=v_uid
    and tm.membership_role in ('head_coach','co_coach')
    and tm.team_id in (v_match.home_team_id,v_match.away_team_id)
  limit 1;
  if v_team_id is null or not private.is_team_coach(v_team_id) then
    raise exception 'Solo el DT de uno de los equipos puede reportar el partido.';
  end if;
  select * into v_lineup from public.match_team_lineups
  where match_id=p_match_id and team_id=v_team_id;
  if not found then raise exception 'Primero guarda la formación y alineación de tu equipo.'; end if;
  if exists (
    select 1 from jsonb_to_recordset(coalesce(p_player_stats,'[]'::jsonb))
      as x(player_id uuid, goals integer, assists integer, red_cards integer, mvp boolean)
    where x.player_id is null
       or coalesce(x.goals,0)<0 or coalesce(x.assists,0)<0 or coalesce(x.red_cards,0)<0
       or not exists (
         select 1 from jsonb_array_elements(v_lineup.slots) s
         where (s->>'player_id')::uuid=x.player_id
           and coalesce((s->>'played')::boolean,true)
       )
  ) then raise exception 'Las estadísticas deben corresponder a jugadores que participaron en tu alineación.'; end if;
  if (select count(*) from jsonb_to_recordset(coalesce(p_player_stats,'[]'::jsonb)) as x(player_id uuid)) <>
     (select count(distinct x.player_id) from jsonb_to_recordset(coalesce(p_player_stats,'[]'::jsonb)) as x(player_id uuid)) then
    raise exception 'No puedes repetir un jugador en las estadísticas.';
  end if;
  if coalesce((select sum(x.goals) from jsonb_to_recordset(coalesce(p_player_stats,'[]'::jsonb)) as x(player_id uuid,goals integer)),0) > p_goals_for then
    raise exception 'Los goles individuales no pueden superar los goles del equipo.';
  end if;
  if exists (
    select 1 from public.match_team_reports r
    where r.match_id=p_match_id and r.team_id=v_team_id and r.status='confirmed'
  ) then raise exception 'El rival ya confirmó este reporte; solicita una revisión a administración.'; end if;

  insert into public.match_team_reports(match_id,team_id,reported_by,goals_for,goals_against,player_stats,status,confirmed_by,confirmed_at,submitted_at,updated_at)
  values(p_match_id,v_team_id,v_uid,p_goals_for,p_goals_against,coalesce(p_player_stats,'[]'::jsonb),'submitted',null,null,now(),now())
  on conflict(match_id,team_id) do update
    set reported_by=excluded.reported_by,
        goals_for=excluded.goals_for,
        goals_against=excluded.goals_against,
        player_stats=excluded.player_stats,
        status='submitted',
        confirmed_by=null,
        confirmed_at=null,
        disputed_reason=null,
        submitted_at=now(),
        updated_at=now()
  returning id into v_id;
  return v_id;
end;
$function$;

create or replace function public.nexus_confirm_opponent_match_report(p_match_id uuid)
returns jsonb
language plpgsql
security definer
set search_path to 'pg_catalog', 'public', 'private'
as $function$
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
  return jsonb_build_object('status','confirmed','home_goals',v_opponent_report.goals_for,'away_goals',v_my_report.goals_for);
end;
$function$;

revoke all on function public.nexus_save_match_lineup(uuid,text,jsonb) from public;
revoke all on function public.nexus_submit_team_match_report(uuid,integer,integer,jsonb) from public;
revoke all on function public.nexus_confirm_opponent_match_report(uuid) from public;
grant execute on function public.nexus_save_match_lineup(uuid,text,jsonb) to authenticated;
grant execute on function public.nexus_submit_team_match_report(uuid,integer,integer,jsonb) to authenticated;
grant execute on function public.nexus_confirm_opponent_match_report(uuid) to authenticated;
