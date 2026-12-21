create unique index if not exists draft_team_order_season_team_uidx
  on public.draft_team_order(season_id, team_id);
create unique index if not exists draft_team_order_season_position_uidx
  on public.draft_team_order(season_id, draw_position);
create unique index if not exists draft_picks_season_pick_number_uidx
  on public.draft_picks(season_id, pick_number);
create unique index if not exists draft_picks_season_player_uidx
  on public.draft_picks(season_id, player_id);
create unique index if not exists league_standings_season_team_uidx
  on public.league_standings(season_id, team_id);
create unique index if not exists league_fixtures_season_pair_leg_uidx
  on public.league_fixtures(season_id, home_team_id, away_team_id, leg);

create or replace function public.nexus_generate_draft_order(p_season_id uuid)
returns table(draw_position integer, team_id uuid, team_name text)
language plpgsql
security invoker
set search_path = pg_catalog, public, private
as $$
declare
  v_count integer;
begin
  if auth.uid() is null or not private.is_nexus_admin() then
    raise exception 'Solo el administrador de NEXUS puede realizar el sorteo.';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(p_season_id::text, 7319));
  perform 1 from public.seasons s where s.id = p_season_id for update;
  if not found then raise exception 'La temporada indicada no existe.'; end if;

  select count(*) into v_count from public.draft_team_order o where o.season_id=p_season_id;
  if v_count = 0 then
    insert into public.draft_team_order(season_id,team_id,draw_position,created_by)
    select p_season_id, t.id,
           row_number() over (order by random())::integer,
           auth.uid()
    from public.teams t;
    get diagnostics v_count = row_count;
    if v_count = 0 then raise exception 'No hay equipos registrados para sortear.'; end if;
  end if;

  return query
  select o.draw_position,o.team_id,t.name
  from public.draft_team_order o
  join public.teams t on t.id=o.team_id
  where o.season_id=p_season_id
  order by o.draw_position;
end;
$$;

create or replace function public.nexus_generate_league_fixtures(p_season_id uuid)
returns integer
language plpgsql
security invoker
set search_path = pg_catalog, public, private
as $$
declare
  v_count integer;
  v_existing integer;
begin
  if auth.uid() is null or not private.is_nexus_admin() then
    raise exception 'Solo el administrador de NEXUS puede generar el calendario.';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(p_season_id::text, 9842));
  perform 1 from public.seasons s where s.id=p_season_id for update;
  if not found then raise exception 'La temporada indicada no existe.'; end if;

  select count(*) into v_existing from public.league_fixtures f where f.season_id=p_season_id;
  if v_existing > 0 then
    raise exception 'Esta temporada ya tiene calendario. No se duplicará ni sobrescribirá.';
  end if;

  with pairings as (
    select a.id as team_a, b.id as team_b,
           row_number() over (order by a.created_at, a.id, b.created_at, b.id)::integer as round_no
    from public.teams a
    join public.teams b on a.id < b.id
  ),
  fixtures as (
    select p_season_id as season_id, team_a as home_team_id, team_b as away_team_id, 1 as leg, round_no as round_number from pairings
    union all
    select p_season_id, team_b, team_a, 2, round_no + (select count(*) from pairings) from pairings
  )
  insert into public.league_fixtures(season_id,home_team_id,away_team_id,leg,round_number,status)
  select season_id,home_team_id,away_team_id,leg,round_number,'pending' from fixtures;

  get diagnostics v_count = row_count;
  if v_count=0 then raise exception 'Se necesitan al menos dos equipos para generar el calendario.'; end if;
  return v_count;
end;
$$;

create or replace function private.refresh_nexus_league_standings(p_season_id uuid)
returns void
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
begin
  insert into public.league_standings
    (season_id,team_id,played,won,drawn,lost,goals_for,goals_against,goal_difference,points)
  with team_results as (
    select f.season_id, f.home_team_id as team_id,
           1 as played,
           case when m.home_goals>m.away_goals then 1 else 0 end as won,
           case when m.home_goals=m.away_goals then 1 else 0 end as drawn,
           case when m.home_goals<m.away_goals then 1 else 0 end as lost,
           m.home_goals as gf, m.away_goals as ga
    from public.league_fixtures f
    join public.matches m on m.id=f.match_id
    where f.season_id=p_season_id and m.status='finished'
    union all
    select f.season_id, f.away_team_id,
           1,
           case when m.away_goals>m.home_goals then 1 else 0 end,
           case when m.away_goals=m.home_goals then 1 else 0 end,
           case when m.away_goals<m.home_goals then 1 else 0 end,
           m.away_goals, m.home_goals
    from public.league_fixtures f
    join public.matches m on m.id=f.match_id
    where f.season_id=p_season_id and m.status='finished'
  ),
  totals as (
    select f.season_id, t.id as team_id,
      coalesce(sum(r.played),0)::integer as played,
      coalesce(sum(r.won),0)::integer as won,
      coalesce(sum(r.drawn),0)::integer as drawn,
      coalesce(sum(r.lost),0)::integer as lost,
      coalesce(sum(r.gf),0)::integer as goals_for,
      coalesce(sum(r.ga),0)::integer as goals_against,
      (coalesce(sum(r.gf),0)-coalesce(sum(r.ga),0))::integer as goal_difference,
      (coalesce(sum(r.won)*3,0)+coalesce(sum(r.drawn),0))::integer as points
    from (select distinct season_id from public.league_fixtures where season_id=p_season_id) f
    cross join (select distinct team_id from (
      select home_team_id as team_id from public.league_fixtures where season_id=p_season_id
      union select away_team_id from public.league_fixtures where season_id=p_season_id
    ) x) t
    left join team_results r on r.season_id=f.season_id and r.team_id=t.team_id
    group by f.season_id,t.team_id
  )
  select season_id,team_id,played,won,drawn,lost,goals_for,goals_against,goal_difference,points from totals
  on conflict (season_id,team_id) do update set
    played=excluded.played, won=excluded.won, drawn=excluded.drawn,
    lost=excluded.lost, goals_for=excluded.goals_for,
    goals_against=excluded.goals_against, goal_difference=excluded.goal_difference,
    points=excluded.points;

  with ranked as (
    select id, row_number() over(order by points desc, goal_difference desc, goals_for desc, team_id)::integer as pos
    from public.league_standings where season_id=p_season_id
  )
  update public.league_standings s set position=r.pos
  from ranked r where s.id=r.id;
end;
$$;

create or replace function private.nexus_matches_refresh_standings_trigger()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_season uuid;
begin
  v_season := coalesce(new.season_id, old.season_id);
  if v_season is not null then
    perform private.refresh_nexus_league_standings(v_season);
  end if;
  if tg_op='UPDATE' and old.season_id is distinct from new.season_id and old.season_id is not null then
    perform private.refresh_nexus_league_standings(old.season_id);
  end if;
  return coalesce(new,old);
end;
$$;

drop trigger if exists nexus_matches_refresh_standings on public.matches;
create trigger nexus_matches_refresh_standings
after insert or update of home_goals,away_goals,status,season_id or delete
on public.matches
for each row execute function private.nexus_matches_refresh_standings_trigger();

revoke all on function public.nexus_generate_draft_order(uuid) from public, anon;
grant execute on function public.nexus_generate_draft_order(uuid) to authenticated;
revoke all on function public.nexus_generate_league_fixtures(uuid) from public, anon;
grant execute on function public.nexus_generate_league_fixtures(uuid) to authenticated;
revoke all on function private.refresh_nexus_league_standings(uuid) from public, anon, authenticated;
revoke all on function private.nexus_matches_refresh_standings_trigger() from public, anon, authenticated;
