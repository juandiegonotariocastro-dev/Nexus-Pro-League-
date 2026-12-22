-- Tournament engines for single elimination and Swiss rounds.
-- Double elimination remains deliberately disabled until upper/lower bracket routing is fully tested.

create table if not exists public.competition_bracket_nodes (
  id uuid primary key default gen_random_uuid(),
  competition_id uuid not null references public.competitions(id) on delete cascade,
  round_id uuid not null references public.competition_rounds(id) on delete cascade,
  round_number integer not null check (round_number>0),
  match_number integer not null check (match_number>0),
  team_a_id uuid references public.teams(id),
  team_b_id uuid references public.teams(id),
  match_id uuid references public.matches(id) on delete set null,
  winner_team_id uuid references public.teams(id),
  next_node_id uuid references public.competition_bracket_nodes(id),
  next_slot text check (next_slot in ('a','b')),
  status text not null default 'waiting'
    check (status in ('waiting','scheduled','bye','completed','awaiting_tiebreak')),
  created_at timestamptz not null default now(),
  unique(competition_id,round_number,match_number)
);
create index if not exists competition_bracket_order_idx
  on public.competition_bracket_nodes(competition_id,round_number,match_number);
alter table public.competition_bracket_nodes enable row level security;
grant select on public.competition_bracket_nodes to anon,authenticated;
drop policy if exists competition_bracket_public_read on public.competition_bracket_nodes;
create policy competition_bracket_public_read on public.competition_bracket_nodes
  for select to anon,authenticated using (true);

create table if not exists public.competition_swiss_byes (
  id uuid primary key default gen_random_uuid(),
  competition_id uuid not null references public.competitions(id) on delete cascade,
  round_number integer not null check (round_number>0),
  team_id uuid not null references public.teams(id),
  bye_points integer not null default 3 check (bye_points between 0 and 10),
  created_at timestamptz not null default now(),
  unique(competition_id,round_number),
  unique(competition_id,team_id,round_number)
);
alter table public.competition_swiss_byes enable row level security;
grant select on public.competition_swiss_byes to anon,authenticated;
drop policy if exists competition_swiss_byes_public_read on public.competition_swiss_byes;
create policy competition_swiss_byes_public_read on public.competition_swiss_byes
  for select to anon,authenticated using (true);

create or replace function private.nexus_advance_bracket_node(p_node_id uuid)
returns void
language plpgsql
security definer
set search_path=public,private,pg_temp
as $$
declare
  v_node public.competition_bracket_nodes%rowtype;
  v_next public.competition_bracket_nodes%rowtype;
  v_match_id uuid;
begin
  select * into v_node from public.competition_bracket_nodes where id=p_node_id for update;
  if not found or v_node.winner_team_id is null then return; end if;
  if v_node.next_node_id is null then
    update public.competitions
      set champion_team_id=v_node.winner_team_id,status='completed'
      where id=v_node.competition_id;
    return;
  end if;

  select * into v_next from public.competition_bracket_nodes where id=v_node.next_node_id for update;
  if not found then raise exception 'Siguiente nodo de bracket no encontrado.'; end if;
  if v_node.next_slot='a' then
    if v_next.team_a_id is not null and v_next.team_a_id<>v_node.winner_team_id then
      raise exception 'Conflicto de equipo en la plaza A del bracket.';
    end if;
    update public.competition_bracket_nodes set team_a_id=v_node.winner_team_id where id=v_next.id returning * into v_next;
  else
    if v_next.team_b_id is not null and v_next.team_b_id<>v_node.winner_team_id then
      raise exception 'Conflicto de equipo en la plaza B del bracket.';
    end if;
    update public.competition_bracket_nodes set team_b_id=v_node.winner_team_id where id=v_next.id returning * into v_next;
  end if;

  if v_next.team_a_id is not null and v_next.team_b_id is not null and v_next.match_id is null then
    insert into public.matches(
      season_id,home_team_id,away_team_id,status,competition_id,
      competition_round_id,match_number
    )
    select c.season_id,v_next.team_a_id,v_next.team_b_id,'scheduled',
      v_next.competition_id,v_next.round_id,
      (v_next.round_number*1000)+v_next.match_number
    from public.competitions c where c.id=v_next.competition_id
    returning id into v_match_id;
    update public.competition_bracket_nodes
      set match_id=v_match_id,status='scheduled'
      where id=v_next.id;
  end if;
end;
$$;
revoke all on function private.nexus_advance_bracket_node(uuid) from public,anon,authenticated;

create or replace function private.nexus_sync_competition_bracket_result()
returns trigger
language plpgsql
security definer
set search_path=public,private,pg_temp
as $$
declare
  v_node_id uuid;
begin
  if new.status='finished' and new.competition_id is not null then
    select id into v_node_id from public.competition_bracket_nodes where match_id=new.id for update;
    if v_node_id is not null then
      if new.winner_team_id is null then
        update public.competition_bracket_nodes set status='awaiting_tiebreak' where id=v_node_id;
      else
        update public.competition_bracket_nodes
          set winner_team_id=new.winner_team_id,status='completed'
          where id=v_node_id;
        perform private.nexus_advance_bracket_node(v_node_id);
      end if;
    end if;
  end if;
  return new;
end;
$$;
revoke all on function private.nexus_sync_competition_bracket_result() from public,anon,authenticated;
drop trigger if exists nexus_competition_bracket_result on public.matches;
create trigger nexus_competition_bracket_result
  after update of status,winner_team_id on public.matches
  for each row execute function private.nexus_sync_competition_bracket_result();

create or replace function public.nexus_generate_single_elimination_bracket(p_competition_id uuid)
returns integer
language plpgsql
security definer
set search_path=public,private,pg_temp
as $$
declare
  v_comp public.competitions%rowtype;
  v_teams uuid[];
  v_team_count integer;
  v_bracket_size integer:=1;
  v_round_count integer:=0;
  v_match_count integer;
  v_round integer;
  v_nodes integer;
  v_node_no integer;
  v_team_index integer;
  v_round_id uuid;
  v_node_id uuid;
  v_match_id uuid;
  v_matches integer:=0;
begin
  if not private.is_nexus_admin() then raise exception 'Solo administración puede generar el bracket.'; end if;
  select * into v_comp from public.competitions where id=p_competition_id for update;
  if not found then raise exception 'La competición no existe.'; end if;
  if v_comp.format<>'single_elimination' then raise exception 'La competición no usa eliminación directa.'; end if;
  if v_comp.status not in ('registration','upcoming') then raise exception 'La competición ya está iniciada.'; end if;
  if exists(select 1 from public.matches where competition_id=p_competition_id)
    or exists(select 1 from public.competition_bracket_nodes where competition_id=p_competition_id) then
    raise exception 'Ya existe un calendario o bracket para esta competición.';
  end if;
  select array_agg(team_id order by random()),count(*) into v_teams,v_team_count
  from public.competition_entries where competition_id=p_competition_id and status='registered';
  if coalesce(v_team_count,0)<v_comp.min_teams then raise exception 'No se alcanza el mínimo de clubes inscritos.'; end if;
  if v_comp.max_teams is not null and v_team_count>v_comp.max_teams then raise exception 'Se supera el máximo de clubes.'; end if;

  while v_bracket_size<v_team_count loop
    v_bracket_size:=v_bracket_size*2;
    v_round_count:=v_round_count+1;
  end loop;
  v_match_count:=v_team_count-(v_bracket_size/2);

  for v_round in 1..v_round_count loop
    insert into public.competition_rounds(competition_id,round_number,round_name,status,round_stage)
    values(p_competition_id,v_round,
      case when v_round=v_round_count then 'Final' else 'Eliminación directa · Ronda '||v_round end,
      'pending','knockout')
    returning id into v_round_id;
    v_nodes:=v_bracket_size/(2^v_round)::integer;
    for v_node_no in 1..v_nodes loop
      insert into public.competition_bracket_nodes(
        competition_id,round_id,round_number,match_number,status
      ) values(p_competition_id,v_round_id,v_round,v_node_no,'waiting');
    end loop;
  end loop;

  update public.competition_bracket_nodes n
  set next_node_id=n2.id,
      next_slot=case when mod(n.match_number,2)=1 then 'a' else 'b' end
  from public.competition_bracket_nodes n2
  where n.competition_id=p_competition_id
    and n2.competition_id=p_competition_id
    and n2.round_number=n.round_number+1
    and n2.match_number=((n.match_number+1)/2);

  for v_node_no in 1..(v_bracket_size/2) loop
    if v_node_no<=v_match_count then
      v_team_index:=(v_node_no*2)-1;
      update public.competition_bracket_nodes
      set team_a_id=v_teams[v_team_index],team_b_id=v_teams[v_team_index+1],status='scheduled'
      where competition_id=p_competition_id and round_number=1 and match_number=v_node_no
      returning id,round_id into v_node_id,v_round_id;
      insert into public.matches(season_id,home_team_id,away_team_id,status,competition_id,competition_round_id,match_number)
      values(v_comp.season_id,v_teams[v_team_index],v_teams[v_team_index+1],'scheduled',p_competition_id,v_round_id,1000+v_node_no)
      returning id into v_match_id;
      update public.competition_bracket_nodes set match_id=v_match_id where id=v_node_id;
      v_matches:=v_matches+1;
    else
      v_team_index:=v_team_count-(v_bracket_size/2)+v_node_no;
      update public.competition_bracket_nodes
      set team_a_id=v_teams[v_team_index],winner_team_id=v_teams[v_team_index],status='bye'
      where competition_id=p_competition_id and round_number=1 and match_number=v_node_no
      returning id into v_node_id;
      perform private.nexus_advance_bracket_node(v_node_id);
    end if;
  end loop;
  update public.competitions set status='active' where id=p_competition_id;
  return v_matches;
end;
$$;
revoke all on function public.nexus_generate_single_elimination_bracket(uuid) from public,anon;
grant execute on function public.nexus_generate_single_elimination_bracket(uuid) to authenticated;

create or replace function public.nexus_resolve_competition_bracket_tie(
  p_node_id uuid,
  p_winner_team_id uuid
) returns void
language plpgsql
security definer
set search_path=public,private,pg_temp
as $$
declare
  v_node public.competition_bracket_nodes%rowtype;
begin
  if not private.is_nexus_admin() then raise exception 'Solo administración puede resolver el desempate.'; end if;
  select * into v_node from public.competition_bracket_nodes where id=p_node_id for update;
  if not found or v_node.status<>'awaiting_tiebreak' then raise exception 'El partido no está pendiente de desempate.'; end if;
  if p_winner_team_id not in (v_node.team_a_id,v_node.team_b_id) then raise exception 'El ganador debe ser uno de los dos clubes del partido.'; end if;
  if v_node.match_id is null then raise exception 'El nodo no tiene partido asociado.'; end if;
  update public.matches set winner_team_id=p_winner_team_id where id=v_node.match_id;

end;
$$;
revoke all on function public.nexus_resolve_competition_bracket_tie(uuid,uuid) from public,anon;
grant execute on function public.nexus_resolve_competition_bracket_tie(uuid,uuid) to authenticated;

create or replace function public.nexus_generate_swiss_round(p_competition_id uuid)
returns integer
language plpgsql
security definer
set search_path=public,private,pg_temp
as $$
declare
  v_comp public.competitions%rowtype;
  v_teams uuid[];
  v_team_count integer;
  v_round integer;
  v_max_rounds integer;
  v_bye_points integer;
  v_bye_team uuid;
  v_a uuid;
  v_b uuid;
  v_paired uuid[]:=array[]::uuid[];
  v_round_id uuid;
  v_match_no integer:=0;
  v_match_id uuid;
begin
  if not private.is_nexus_admin() then raise exception 'Solo administración puede generar rondas suizas.'; end if;
  select * into v_comp from public.competitions where id=p_competition_id for update;
  if not found or v_comp.format<>'swiss' then raise exception 'La competición no usa sistema suizo.'; end if;
  if exists(select 1 from public.matches where competition_id=p_competition_id and coalesce(status,'') not in ('finished','cancelled')) then
    raise exception 'La ronda anterior tiene partidos pendientes de confirmación.';
  end if;
  v_max_rounds:=coalesce(nullif(v_comp.competition_policy->>'swiss_rounds','')::integer,nullif(v_comp.competition_policy #>> '{swiss,rounds}','')::integer,5);
  v_bye_points:=coalesce(nullif(v_comp.competition_policy->>'swiss_bye_points','')::integer,nullif(v_comp.competition_policy #>> '{swiss,bye_points}','')::integer,3);
  if v_max_rounds<1 or v_max_rounds>20 then raise exception 'Configura entre 1 y 20 rondas suizas.'; end if;
  if v_bye_points<0 or v_bye_points>10 then raise exception 'Los puntos de bye deben estar entre 0 y 10.'; end if;
  select coalesce(max(round_number),0)+1 into v_round from public.competition_rounds
    where competition_id=p_competition_id and round_stage='swiss';
  if v_round>v_max_rounds then raise exception 'Ya se generaron todas las rondas suizas configuradas.'; end if;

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
    select team_id,sum(bye_points) as bye_score from public.competition_swiss_byes
    where competition_id=p_competition_id group by team_id
  ), scored as (
    select ce.team_id,
      coalesce(sum(x.points),0)+coalesce(max(b.bye_score),0) as points,
      coalesce(sum(x.gf-x.ga),0) as gd,
      coalesce(sum(x.gf),0) as gf
    from public.competition_entries ce
    left join match_points x on x.team_id=ce.team_id
    left join byes b on b.team_id=ce.team_id
    where ce.competition_id=p_competition_id and ce.status='registered'
    group by ce.team_id
  )
  select array_agg(s.team_id order by s.points desc,s.gd desc,s.gf desc,t.name asc),count(*)
  into v_teams,v_team_count
  from scored s join public.teams t on t.id=s.team_id;
  if coalesce(v_team_count,0)<v_comp.min_teams then raise exception 'No se alcanza el mínimo de clubes inscritos.'; end if;
  if v_round=1 then
    select array_agg(team_id order by random()) into v_teams
    from public.competition_entries where competition_id=p_competition_id and status='registered';
    select count(*) into v_team_count from public.competition_entries where competition_id=p_competition_id and status='registered';
  end if;

  if mod(v_team_count,2)=1 then
    select ce.team_id into v_bye_team
    from public.competition_entries ce
    left join (
      select team_id,count(*) as bye_count from public.competition_swiss_byes
      where competition_id=p_competition_id group by team_id
    ) b on b.team_id=ce.team_id
    where ce.competition_id=p_competition_id and ce.status='registered'
    order by coalesce(b.bye_count,0) asc,
      case when v_round=1 then random() else array_position(v_teams,ce.team_id) end desc
    limit 1;
    insert into public.competition_swiss_byes(competition_id,round_number,team_id,bye_points)
    values(p_competition_id,v_round,v_bye_team,v_bye_points);
    v_paired:=array_append(v_paired,v_bye_team);
  end if;

  insert into public.competition_rounds(competition_id,round_number,round_name,status,round_stage)
  values(p_competition_id,v_round,'Sistema suizo · Ronda '||v_round,'pending','swiss')
  returning id into v_round_id;

  foreach v_a in array v_teams loop
    if v_a=any(v_paired) then continue; end if;
    select candidate.team_id into v_b
    from unnest(v_teams) with ordinality candidate(team_id,ord)
    where candidate.team_id<>v_a and not(candidate.team_id=any(v_paired))
      and not exists(
        select 1 from public.matches m
        where m.competition_id=p_competition_id
          and ((m.home_team_id=v_a and m.away_team_id=candidate.team_id)
            or (m.home_team_id=candidate.team_id and m.away_team_id=v_a))
      )
    order by candidate.ord limit 1;
    if v_b is null then
      select candidate.team_id into v_b
      from unnest(v_teams) with ordinality candidate(team_id,ord)
      where candidate.team_id<>v_a and not(candidate.team_id=any(v_paired))
      order by candidate.ord limit 1;
    end if;
    if v_b is null then continue; end if;
    v_match_no:=v_match_no+1;
    insert into public.matches(season_id,home_team_id,away_team_id,status,competition_id,competition_round_id,match_number)
    values(v_comp.season_id,v_a,v_b,'scheduled',p_competition_id,v_round_id,(v_round*1000)+v_match_no)
    returning id into v_match_id;
    v_paired:=array_append(v_paired,v_a);
    v_paired:=array_append(v_paired,v_b);
  end loop;
  update public.competitions set status='active' where id=p_competition_id;
  return v_match_no;
end;
$$;
revoke all on function public.nexus_generate_swiss_round(uuid) from public,anon;
grant execute on function public.nexus_generate_swiss_round(uuid) to authenticated;

create or replace function public.nexus_generate_global_competition_schedule_v2(p_competition_id uuid)
returns integer
language plpgsql
security definer
set search_path=public,private,pg_temp
as $$
declare
  v_format text;
begin
  if not private.is_nexus_admin() then raise exception 'Solo administración puede generar calendarios.'; end if;
  select format into v_format from public.competitions where id=p_competition_id;
  if not found then raise exception 'La competición no existe.'; end if;
  if v_format='single_elimination' then
    return public.nexus_generate_single_elimination_bracket(p_competition_id);
  elsif v_format='swiss' then
    return public.nexus_generate_swiss_round(p_competition_id);
  elsif v_format in ('league','round_robin','groups') then
    return public.nexus_generate_global_competition_schedule_with_policy(p_competition_id);
  else
    raise exception 'El formato de doble eliminación requiere un cuadro superior e inferior y aún no está habilitado.';
  end if;
end;
$$;
revoke all on function public.nexus_generate_global_competition_schedule_v2(uuid) from public,anon;
grant execute on function public.nexus_generate_global_competition_schedule_v2(uuid) to authenticated;

comment on table public.competition_bracket_nodes is 'Public single-elimination bracket progression with byes and official match winners.';
comment on table public.competition_swiss_byes is 'Swiss round byes and policy-configured bye points.';


-- Store the official penalty shootout score alongside the canonical match result.
alter table public.matches
  add column if not exists home_penalties integer,
  add column if not exists away_penalties integer;

create or replace function public.nexus_resolve_competition_bracket_tie_with_penalties(
  p_node_id uuid,p_winner_team_id uuid,p_home_penalties integer,p_away_penalties integer
) returns text
language plpgsql
security definer
set search_path=public,private,pg_temp
as $$
declare v_node public.competition_bracket_nodes%rowtype; v_match public.matches%rowtype;
begin
  if not private.is_nexus_admin() then raise exception 'Solo administración puede validar penales.'; end if;
  select * into v_node from public.competition_bracket_nodes where id=p_node_id for update;
  if not found or v_node.status<>'awaiting_tiebreak' then raise exception 'El nodo no está pendiente de desempate.'; end if;
  if v_node.match_id is null then raise exception 'El nodo no tiene partido asociado.'; end if;
  select * into v_match from public.matches where id=v_node.match_id for update;
  if not found or v_match.status<>'finished' then raise exception 'El partido debe estar finalizado.'; end if;
  if v_match.home_goals is distinct from v_match.away_goals then raise exception 'Solo se registran penales cuando el marcador está empatado.'; end if;
  if p_home_penalties is null or p_away_penalties is null or p_home_penalties<0 or p_away_penalties<0 or p_home_penalties=p_away_penalties then
    raise exception 'La tanda debe tener marcadores enteros distintos.';
  end if;
  if p_winner_team_id is null or p_winner_team_id not in (v_match.home_team_id,v_match.away_team_id) then
    raise exception 'El ganador debe ser uno de los clubes del partido.';
  end if;
  if (p_home_penalties>p_away_penalties and p_winner_team_id<>v_match.home_team_id)
     or (p_away_penalties>p_home_penalties and p_winner_team_id<>v_match.away_team_id) then
    raise exception 'El ganador no coincide con el resultado de los penales.';
  end if;
  update public.matches set home_penalties=p_home_penalties,away_penalties=p_away_penalties,winner_team_id=p_winner_team_id where id=v_match.id;
  return 'Ganador validado por penales y avance del bracket actualizado.';
end;
$$;
revoke all on function public.nexus_resolve_competition_bracket_tie_with_penalties(uuid,uuid,integer,integer) from public,anon;
grant execute on function public.nexus_resolve_competition_bracket_tie_with_penalties(uuid,uuid,integer,integer) to authenticated;
