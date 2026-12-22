-- Auditable Swiss tournament finalization and champion decision.
create table if not exists public.competition_swiss_decisions (
  id uuid primary key default gen_random_uuid(),
  competition_id uuid not null references public.competitions(id) on delete cascade,
  champion_team_id uuid not null references public.teams(id),
  decision_type text not null check (decision_type in ('standings','manual_tiebreak')),
  reason text not null check (length(trim(reason)) between 10 and 2000),
  decided_by uuid not null references public.profiles(id),
  created_at timestamptz not null default now(),
  unique(competition_id)
);
alter table public.competition_swiss_decisions enable row level security;
grant select on public.competition_swiss_decisions to anon,authenticated;
drop policy if exists competition_swiss_decisions_public_read on public.competition_swiss_decisions;
create policy competition_swiss_decisions_public_read on public.competition_swiss_decisions
  for select to anon,authenticated using (true);

create or replace function public.nexus_finalize_swiss_competition(
  p_competition_id uuid,
  p_manual_winner_id uuid default null,
  p_reason text default null
) returns uuid
language plpgsql
security definer
set search_path=public,private,pg_temp
as $$
declare
  v_comp public.competitions%rowtype;
  v_required_rounds integer;
  v_generated_rounds integer;
  v_winner uuid;
  v_top_points integer;
  v_top_gd integer;
  v_top_gf integer;
  v_top_wins integer;
  v_tied integer;
  v_decision text;
  v_reason text;
begin
  if not private.is_nexus_admin() then raise exception 'Solo administración puede finalizar un torneo suizo.'; end if;
  select * into v_comp from public.competitions where id=p_competition_id for update;
  if not found or v_comp.format<>'swiss' then raise exception 'La competición no usa sistema suizo.'; end if;
  if v_comp.status='finished' then raise exception 'La competición ya fue finalizada.'; end if;
  v_required_rounds:=coalesce(nullif(v_comp.competition_policy->>'swiss_rounds','')::integer,5);
  select count(*) into v_generated_rounds from public.competition_rounds
    where competition_id=p_competition_id and round_stage='swiss';
  if v_generated_rounds<v_required_rounds then
    raise exception 'Faltan rondas suizas por generar: % de %.',v_generated_rounds,v_required_rounds;
  end if;
  if exists(select 1 from public.matches where competition_id=p_competition_id and coalesce(status,'') not in ('finished','cancelled')) then
    raise exception 'No se puede finalizar: hay partidos pendientes de confirmar.';
  end if;

  with match_points as (
    select home_team_id team_id,
      case when home_goals>away_goals then 3 when home_goals=away_goals then 1 else 0 end points,
      home_goals gf,away_goals ga
    from public.matches where competition_id=p_competition_id and status='finished'
    union all
    select away_team_id,
      case when away_goals>home_goals then 3 when away_goals=home_goals then 1 else 0 end,
      away_goals,home_goals
    from public.matches where competition_id=p_competition_id and status='finished'
  ), byes as (
    select team_id,sum(bye_points) bye_score from public.competition_swiss_byes
    where competition_id=p_competition_id group by team_id
  ), standings as (
    select ce.team_id,
      coalesce(sum(mp.points),0)+coalesce(max(b.bye_score),0) as points,
      coalesce(sum(mp.gf-mp.ga),0) as goal_difference,
      coalesce(sum(mp.gf),0) as goals_for,
      coalesce(sum(case when mp.points=3 then 1 else 0 end),0) as wins
    from public.competition_entries ce
    left join match_points mp on mp.team_id=ce.team_id
    left join byes b on b.team_id=ce.team_id
    where ce.competition_id=p_competition_id and ce.status='registered'
    group by ce.team_id
  )
  select team_id,points,goal_difference,goals_for,wins
  into v_winner,v_top_points,v_top_gd,v_top_gf,v_top_wins
  from standings
  order by points desc,goal_difference desc,goals_for desc,wins desc,
    (select t.name from public.teams t where t.id=standings.team_id) asc
  limit 1;
  if v_winner is null then raise exception 'No hay clubes inscritos para declarar campeón.'; end if;

  with match_points as (
    select home_team_id team_id,
      case when home_goals>away_goals then 3 when home_goals=away_goals then 1 else 0 end points,
      home_goals gf,away_goals ga
    from public.matches where competition_id=p_competition_id and status='finished'
    union all
    select away_team_id,
      case when away_goals>home_goals then 3 when away_goals=home_goals then 1 else 0 end,
      away_goals,home_goals
    from public.matches where competition_id=p_competition_id and status='finished'
  ), byes as (
    select team_id,sum(bye_points) bye_score from public.competition_swiss_byes
    where competition_id=p_competition_id group by team_id
  ), standings as (
    select ce.team_id,
      coalesce(sum(mp.points),0)+coalesce(max(b.bye_score),0) as points,
      coalesce(sum(mp.gf-mp.ga),0) as goal_difference,
      coalesce(sum(mp.gf),0) as goals_for,
      coalesce(sum(case when mp.points=3 then 1 else 0 end),0) as wins
    from public.competition_entries ce
    left join match_points mp on mp.team_id=ce.team_id
    left join byes b on b.team_id=ce.team_id
    where ce.competition_id=p_competition_id and ce.status='registered'
    group by ce.team_id
  )
  select count(*) into v_tied from standings
  where points=v_top_points and goal_difference=v_top_gd and goals_for=v_top_gf and wins=v_top_wins;

  if p_manual_winner_id is not null then
    if not exists(select 1 from public.competition_entries where competition_id=p_competition_id and team_id=p_manual_winner_id and status='registered') then
      raise exception 'El campeón manual debe estar inscrito en la competición.';
    end if;
    if length(trim(coalesce(p_reason,'')))<10 then raise exception 'Explica el criterio del desempate manual (mínimo 10 caracteres).'; end if;
    v_winner:=p_manual_winner_id;
    v_decision:='manual_tiebreak';
    v_reason:=trim(p_reason);
  else
    if v_tied>1 then raise exception 'Empate en los criterios publicados. Se requiere un desempate manual justificado.'; end if;
    v_decision:='standings';
    v_reason:='Campeón determinado por puntos, diferencia de goles, goles a favor y victorias.';
  end if;

  insert into public.competition_swiss_decisions(competition_id,champion_team_id,decision_type,reason,decided_by)
  values(p_competition_id,v_winner,v_decision,v_reason,auth.uid());
  update public.competitions set champion_team_id=v_winner,status='finished',finished_at=coalesce(finished_at,now()) where id=p_competition_id;
  return v_winner;
end;
$$;
revoke all on function public.nexus_finalize_swiss_competition(uuid,uuid,text) from public,anon;
grant execute on function public.nexus_finalize_swiss_competition(uuid,uuid,text) to authenticated;
