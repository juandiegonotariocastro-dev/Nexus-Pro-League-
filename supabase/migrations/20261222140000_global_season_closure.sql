-- Auditable season closure and official champion selection for supported competition formats.

alter table public.competitions
  add column if not exists finished_at timestamptz;

create or replace function public.nexus_finalize_global_competition(p_competition_id uuid)
returns uuid
language plpgsql
security definer
set search_path=public,private,pg_temp
as $$
declare
  v_comp public.competitions%rowtype;
  v_champion uuid;
  v_team_count integer;
  v_match_count integer;
  v_round_count integer;
  v_max_rounds integer;
begin
  if not private.is_nexus_admin() then raise exception 'Solo administración puede cerrar una competición.'; end if;
  select * into v_comp from public.competitions where id=p_competition_id for update;
  if not found then raise exception 'La competición no existe.'; end if;
  if v_comp.status='finished' and v_comp.champion_team_id is not null then
    update public.competitions set finished_at=coalesce(finished_at,now()) where id=p_competition_id;
    return v_comp.champion_team_id;
  end if;
  select count(*) into v_team_count from public.competition_entries
    where competition_id=p_competition_id and status='registered';
  if v_team_count<v_comp.min_teams then raise exception 'La competición no alcanzó el mínimo de clubes.'; end if;
  if exists(select 1 from public.matches where competition_id=p_competition_id
    and coalesce(status,'scheduled') not in ('finished','cancelled')) then
    raise exception 'No se puede cerrar: todavía existen partidos pendientes.';
  end if;
  if exists(select 1 from public.matches where competition_id=p_competition_id
    and status='finished' and (home_goals is null or away_goals is null)) then
    raise exception 'Hay partidos finalizados sin marcador oficial.';
  end if;
  select count(*) into v_match_count from public.matches
    where competition_id=p_competition_id and status='finished';

  if v_comp.format='single_elimination' then
    select champion_team_id into v_champion from public.competitions where id=p_competition_id;
    if v_champion is null then raise exception 'El bracket todavía no tiene campeón validado.'; end if;
  elsif v_comp.format in ('league','round_robin') then
    if v_match_count=0 then raise exception 'No hay partidos oficiales para calcular la tabla final.'; end if;
    with results as (
      select home_team_id as team_id,
        case when home_goals>away_goals then 3 when home_goals=away_goals then 1 else 0 end as points,
        home_goals as gf,away_goals as ga,
        case when home_goals>away_goals then 1 else 0 end as wins
      from public.matches where competition_id=p_competition_id and status='finished'
      union all
      select away_team_id,
        case when away_goals>home_goals then 3 when away_goals=home_goals then 1 else 0 end,
        away_goals,home_goals,
        case when away_goals>home_goals then 1 else 0 end
      from public.matches where competition_id=p_competition_id and status='finished'
    ), standings as (
      select ce.team_id,coalesce(sum(r.points),0)::integer as points,
        coalesce(sum(r.gf-r.ga),0)::integer as goal_difference,
        coalesce(sum(r.gf),0)::integer as goals_for,
        coalesce(sum(r.wins),0)::integer as wins,t.name
      from public.competition_entries ce
      join public.teams t on t.id=ce.team_id
      left join results r on r.team_id=ce.team_id
      where ce.competition_id=p_competition_id and ce.status='registered'
      group by ce.team_id,t.name
    )
    select team_id into v_champion from standings
    order by points desc,goal_difference desc,goals_for desc,wins desc,name asc
    limit 1;
  elsif v_comp.format='swiss' then
    select count(*) into v_round_count from public.competition_rounds
      where competition_id=p_competition_id and round_stage='swiss';
    v_max_rounds:=coalesce(nullif(v_comp.competition_policy->>'swiss_rounds','')::integer,ceil(ln(v_team_count::numeric)/ln(2::numeric))::integer);
    v_max_rounds:=greatest(1,least(12,v_max_rounds));
    if v_round_count<v_max_rounds then raise exception 'Faltan rondas Swiss: % de %.',v_round_count,v_max_rounds; end if;
    if v_match_count=0 then raise exception 'No hay partidos Swiss oficiales.'; end if;
    with results as (
      select home_team_id as team_id,
        case when home_goals>away_goals then 3 when home_goals=away_goals then 1 else 0 end as points,
        home_goals as gf,away_goals as ga,
        case when home_goals>away_goals then 1 else 0 end as wins
      from public.matches where competition_id=p_competition_id and status='finished'
      union all
      select away_team_id,
        case when away_goals>home_goals then 3 when away_goals=home_goals then 1 else 0 end,
        away_goals,home_goals,
        case when away_goals>home_goals then 1 else 0 end
      from public.matches where competition_id=p_competition_id and status='finished' and away_team_id is not null
      union all
      select team_id,bye_points,0,0,0 from public.competition_swiss_byes
      where competition_id=p_competition_id
    ), standings as (
      select ce.team_id,coalesce(sum(r.points),0)::integer as points,
        coalesce(sum(r.gf-r.ga),0)::integer as goal_difference,
        coalesce(sum(r.gf),0)::integer as goals_for,
        coalesce(sum(r.wins),0)::integer as wins,t.name
      from public.competition_entries ce
      join public.teams t on t.id=ce.team_id
      left join results r on r.team_id=ce.team_id
      where ce.competition_id=p_competition_id and ce.status='registered'
      group by ce.team_id,t.name
    )
    select team_id into v_champion from standings
    order by points desc,goal_difference desc,goals_for desc,wins desc,name asc
    limit 1;
  elsif v_comp.format='groups' then
    raise exception 'La fase de grupos requiere que se complete su fase final antes del cierre.';
  elsif v_comp.format='double_elimination' then
    raise exception 'El motor de doble eliminación todavía no está habilitado.';
  else
    raise exception 'Formato no compatible con cierre automático.';
  end if;

  if v_champion is null then raise exception 'No se pudo determinar un campeón oficial.'; end if;
  update public.competitions
  set champion_team_id=v_champion,status='finished',finished_at=now()
  where id=p_competition_id;
  return v_champion;
end;
$$;
revoke all on function public.nexus_finalize_global_competition(uuid) from public,anon;
grant execute on function public.nexus_finalize_global_competition(uuid) to authenticated;

comment on function public.nexus_finalize_global_competition(uuid) is 'Closes a fully completed supported competition and records its verified champion; does not fabricate missing results.';
