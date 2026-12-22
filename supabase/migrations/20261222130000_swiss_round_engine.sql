-- Swiss tournament rounds with standings-based pairing and no repeated opponents.
-- Uses the canonical matches table; byes are stored separately so they do not inflate player or club match statistics.

create table if not exists public.competition_swiss_byes (
  id uuid primary key default gen_random_uuid(),
  competition_id uuid not null references public.competitions(id) on delete cascade,
  round_id uuid not null references public.competition_rounds(id) on delete cascade,
  team_id uuid not null references public.teams(id) on delete cascade,
  points_awarded integer not null default 3 check (points_awarded between 0 and 3),
  created_at timestamptz not null default now(),
  unique (competition_id,round_id),
  unique (competition_id,team_id,round_id)
);
create index if not exists competition_swiss_byes_team_idx
  on public.competition_swiss_byes(competition_id,team_id);
alter table public.competition_swiss_byes enable row level security;
grant select on public.competition_swiss_byes to anon,authenticated;
drop policy if exists competition_swiss_byes_public_read on public.competition_swiss_byes;
create policy competition_swiss_byes_public_read on public.competition_swiss_byes
  for select to anon,authenticated using (true);

create or replace function public.nexus_generate_next_swiss_round(p_competition_id uuid)
returns integer
language plpgsql
security definer
set search_path=public,private,pg_temp
as $$
declare
  v_comp public.competitions%rowtype;
  v_team_ids uuid[];
  v_team_count integer;
  v_round_count integer;
  v_max_rounds integer;
  v_round_id uuid;
  v_round_number integer;
  v_round_name text;
  v_match_no integer;
  v_home uuid;
  v_away uuid;
  v_j integer;
  v_bye uuid;
  v_added integer:=0;
  v_pending integer;
begin
  if not private.is_nexus_admin() then
    raise exception 'Solo administración puede generar rondas Swiss.';
  end if;
  select * into v_comp from public.competitions where id=p_competition_id for update;
  if not found then raise exception 'La competición no existe.'; end if;
  if v_comp.format<>'swiss' then raise exception 'La competición no usa el formato Swiss.'; end if;
  if v_comp.status not in ('registration','upcoming','active') then
    raise exception 'La competición no está abierta para generar rondas.';
  end if;

  select count(*) into v_team_count
  from public.competition_entries
  where competition_id=p_competition_id and status='registered';
  if v_team_count<v_comp.min_teams then raise exception 'No se alcanza el mínimo de clubes inscritos.'; end if;
  if v_comp.max_teams is not null and v_team_count>v_comp.max_teams then raise exception 'Se supera el máximo de clubes.'; end if;

  select count(*) into v_round_count
  from public.competition_rounds
  where competition_id=p_competition_id and round_stage='swiss';
  v_max_rounds:=coalesce(nullif(v_comp.competition_policy->>'swiss_rounds','')::integer,ceil(ln(v_team_count::numeric)/ln(2::numeric))::integer);
  v_max_rounds:=greatest(1,least(12,v_max_rounds));
  if v_round_count>=v_max_rounds then raise exception 'La competición ya completó sus % rondas Swiss.',v_max_rounds; end if;

  select count(*) into v_pending
  from public.matches m
  join public.competition_rounds r on r.id=m.competition_round_id
  where m.competition_id=p_competition_id and r.round_stage='swiss'
    and coalesce(m.status,'scheduled') not in ('finished','cancelled');
  if v_pending>0 then raise exception 'No se puede emparejar otra ronda mientras existan partidos pendientes.'; end if;

  v_round_number:=v_round_count+1;
  v_round_name:='Swiss · Ronda '||v_round_number;
  insert into public.competition_rounds(competition_id,round_number,round_name,status,round_stage)
  values(p_competition_id,coalesce((select max(round_number) from public.competition_rounds where competition_id=p_competition_id),0)+1,v_round_name,'pending','swiss')
  returning id into v_round_id;

  select coalesce(max(match_number),0) into v_match_no
  from public.matches where competition_id=p_competition_id;

  with played as (
    select m.home_team_id as team_id,
      case when m.home_goals>m.away_goals then 3 when m.home_goals=m.away_goals then 1 else 0 end as pts,
      m.home_goals as gf,m.away_goals as ga,
      case when m.home_goals>m.away_goals then 1 else 0 end as wins,
      1 as played
    from public.matches m join public.competition_rounds r on r.id=m.competition_round_id
    where m.competition_id=p_competition_id and r.round_stage='swiss' and m.status='finished'
    union all
    select m.away_team_id,
      case when m.away_goals>m.home_goals then 3 when m.away_goals=m.home_goals then 1 else 0 end,
      m.away_goals,m.home_goals,
      case when m.away_goals>m.home_goals then 1 else 0 end,1
    from public.matches m join public.competition_rounds r on r.id=m.competition_round_id
    where m.competition_id=p_competition_id and r.round_stage='swiss'
      and m.status='finished' and m.away_team_id is not null
    union all
    select b.team_id,b.points_awarded,0,0,0,0
    from public.competition_swiss_byes b where b.competition_id=p_competition_id
  ), standings as (
    select ce.team_id,coalesce(sum(p.pts),0)::integer as points,
      coalesce(sum(p.gf),0)::integer as gf,coalesce(sum(p.ga),0)::integer as ga,
      coalesce(sum(p.wins),0)::integer as wins,coalesce(sum(p.played),0)::integer as played,
      t.name as team_name
    from public.competition_entries ce
    join public.teams t on t.id=ce.team_id
    left join played p on p.team_id=ce.team_id
    where ce.competition_id=p_competition_id and ce.status='registered'
    group by ce.team_id,t.name
  )
  select array_agg(team_id order by points desc,(gf-ga) desc,gf desc,wins desc,team_name asc)
  into v_team_ids from standings;

  if mod(v_team_count,2)=1 then
    with played as (
      select m.home_team_id as team_id,
        case when m.home_goals>m.away_goals then 3 when m.home_goals=m.away_goals then 1 else 0 end as pts,
        m.home_goals as gf,m.away_goals as ga
      from public.matches m join public.competition_rounds r on r.id=m.competition_round_id
      where m.competition_id=p_competition_id and r.round_stage='swiss' and m.status='finished'
      union all
      select m.away_team_id,
        case when m.away_goals>m.home_goals then 3 when m.away_goals=m.home_goals then 1 else 0 end,
        m.away_goals,m.home_goals
      from public.matches m join public.competition_rounds r on r.id=m.competition_round_id
      where m.competition_id=p_competition_id and r.round_stage='swiss' and m.status='finished' and m.away_team_id is not null
      union all
      select b.team_id,b.points_awarded,0,0 from public.competition_swiss_byes b where b.competition_id=p_competition_id
    ), standings as (
      select ce.team_id,coalesce(sum(p.pts),0)::integer as points,
        coalesce(sum(p.gf),0)::integer as gf,coalesce(sum(p.ga),0)::integer as ga,
        t.name
      from public.competition_entries ce join public.teams t on t.id=ce.team_id
      left join played p on p.team_id=ce.team_id
      where ce.competition_id=p_competition_id and ce.status='registered'
      group by ce.team_id,t.name
    )
    select s.team_id into v_bye
    from standings s
    where not exists(select 1 from public.competition_swiss_byes b where b.competition_id=p_competition_id and b.team_id=s.team_id)
    order by s.points asc,(s.gf-s.ga) asc,s.gf asc,s.name desc
    limit 1;
    if v_bye is null then raise exception 'No queda un club elegible para recibir el bye sin repetirlo.'; end if;
    insert into public.competition_swiss_byes(competition_id,round_id,team_id)
    values(p_competition_id,v_round_id,v_bye);
    v_team_ids:=array_remove(v_team_ids,v_bye);
  end if;

  while coalesce(cardinality(v_team_ids),0)>0 loop
    v_home:=v_team_ids[1];
    v_away:=null;
    for v_j in 2..cardinality(v_team_ids) loop
      if not exists(
        select 1 from public.matches m
        join public.competition_rounds r on r.id=m.competition_round_id
        where m.competition_id=p_competition_id and r.round_stage='swiss'
          and ((m.home_team_id=v_home and m.away_team_id=v_team_ids[v_j])
            or (m.home_team_id=v_team_ids[v_j] and m.away_team_id=v_home))
      ) then
        v_away:=v_team_ids[v_j];
        exit;
      end if;
    end loop;
    if v_away is null then
      raise exception 'No se encontró rival sin repetición para el club %; revisa emparejamientos antes de continuar.',v_home;
    end if;
    v_match_no:=v_match_no+1;
    insert into public.matches(
      season_id,home_team_id,away_team_id,status,competition_id,
      competition_round_id,match_number
    ) values (
      v_comp.season_id,v_home,v_away,'scheduled',p_competition_id,
      v_round_id,v_match_no
    );
    v_added:=v_added+1;
    v_team_ids:=array_remove(array_remove(v_team_ids,v_home),v_away);
  end loop;

  update public.competitions set status='active' where id=p_competition_id;
  return v_added;
end;
$$;
revoke all on function public.nexus_generate_next_swiss_round(uuid) from public,anon;
grant execute on function public.nexus_generate_next_swiss_round(uuid) to authenticated;

comment on table public.competition_swiss_byes is 'Swiss byes recorded separately from matches so they do not count as played fixtures or affect player statistics.';
