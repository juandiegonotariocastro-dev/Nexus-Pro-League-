-- Single-elimination bracket generation and automatic winner progression.
-- Reuses competitions, competition_rounds and matches; no parallel match store.

alter table public.matches
  add column if not exists home_penalties integer,
  add column if not exists away_penalties integer;

create table if not exists public.competition_bracket_links (
  match_id uuid primary key references public.matches(id) on delete cascade,
  competition_id uuid not null references public.competitions(id) on delete cascade,
  round_index integer not null check (round_index > 0),
  match_index integer not null check (match_index > 0),
  next_match_id uuid references public.matches(id) on delete cascade,
  next_slot text check (next_slot in ('home','away')),
  created_at timestamptz not null default now(),
  unique (competition_id,round_index,match_index),
  check ((next_match_id is null and next_slot is null) or (next_match_id is not null and next_slot is not null))
);
create index if not exists competition_bracket_links_next_idx
  on public.competition_bracket_links(next_match_id);

alter table public.competition_bracket_links enable row level security;
grant select on public.competition_bracket_links to anon,authenticated;
drop policy if exists competition_bracket_links_public_read on public.competition_bracket_links;
create policy competition_bracket_links_public_read on public.competition_bracket_links
  for select to anon,authenticated using (true);

create or replace function private.nexus_progress_single_elimination_match(p_match_id uuid)
returns void
language plpgsql
security definer
set search_path = public, private, pg_temp
as $$
declare
  v_match public.matches%rowtype;
  v_link public.competition_bracket_links%rowtype;
  v_target public.matches%rowtype;
begin
  select * into v_match from public.matches where id=p_match_id;
  if not found or v_match.status<>'finished' or v_match.winner_team_id is null then return; end if;
  select * into v_link from public.competition_bracket_links where match_id=p_match_id;
  if not found then return; end if;

  if v_link.next_match_id is null then
    update public.competitions
    set champion_team_id=v_match.winner_team_id,status='finished'
    where id=v_match.competition_id;
    return;
  end if;

  select * into v_target from public.matches where id=v_link.next_match_id for update;
  if not found then raise exception 'No se encontró el siguiente partido del bracket.'; end if;

  if v_link.next_slot='home' then
    if v_target.home_team_id is not null and v_target.home_team_id<>v_match.winner_team_id then
      raise exception 'Conflicto de avance: la plaza local ya está ocupada.';
    end if;
    update public.matches set home_team_id=v_match.winner_team_id where id=v_target.id;
  else
    if v_target.away_team_id is not null and v_target.away_team_id<>v_match.winner_team_id then
      raise exception 'Conflicto de avance: la plaza visitante ya está ocupada.';
    end if;
    update public.matches set away_team_id=v_match.winner_team_id where id=v_target.id;
  end if;
end;
$$;
revoke all on function private.nexus_progress_single_elimination_match(uuid) from public,anon,authenticated;

create or replace function private.nexus_assign_knockout_winner()
returns trigger
language plpgsql
security definer
set search_path = public, private, pg_temp
as $$
begin
  if new.status='finished' and new.winner_team_id is null
     and new.home_team_id is not null and new.away_team_id is not null
     and new.home_goals is not null and new.away_goals is not null
     and new.home_goals<>new.away_goals
     and exists(select 1 from public.competition_rounds r
                where r.id=new.competition_round_id and r.round_stage='knockout') then
    new.winner_team_id:=case when new.home_goals>new.away_goals then new.home_team_id else new.away_team_id end;
  end if;
  return new;
end;
$$;
revoke all on function private.nexus_assign_knockout_winner() from public,anon,authenticated;
drop trigger if exists nexus_assign_knockout_winner on public.matches;
create trigger nexus_assign_knockout_winner
  before update of status,home_goals,away_goals on public.matches
  for each row execute function private.nexus_assign_knockout_winner();

create or replace function private.nexus_single_elimination_progress_trigger()
returns trigger
language plpgsql
security definer
set search_path = public, private, pg_temp
as $$
begin
  perform private.nexus_progress_single_elimination_match(new.id);
  return new;
end;
$$;
revoke all on function private.nexus_single_elimination_progress_trigger() from public,anon,authenticated;
drop trigger if exists nexus_single_elimination_progress on public.matches;
create trigger nexus_single_elimination_progress
  after update of status,winner_team_id on public.matches
  for each row
  when (new.status='finished' and new.winner_team_id is not null
        and (old.status is distinct from new.status or old.winner_team_id is distinct from new.winner_team_id))
  execute function private.nexus_single_elimination_progress_trigger();

create or replace function public.nexus_generate_single_elimination_bracket(p_competition_id uuid)
returns integer
language plpgsql
security definer
set search_path = public, private, pg_temp
as $$
declare
  v_comp public.competitions%rowtype;
  v_teams uuid[];
  v_team_count integer;
  v_bracket_size integer:=1;
  v_round_count integer:=0;
  v_round integer;
  v_round_size integer;
  v_match_index integer;
  v_round_id uuid;
  v_match_id uuid;
  v_home uuid;
  v_away uuid;
  v_match_number integer:=0;
  v_match record;
  v_pending boolean;
  v_total integer:=0;
begin
  if not private.is_nexus_admin() then raise exception 'Solo administración puede generar el bracket.'; end if;
  select * into v_comp from public.competitions where id=p_competition_id for update;
  if not found then raise exception 'La competición no existe.'; end if;
  if v_comp.format<>'single_elimination' then raise exception 'La competición no usa eliminación directa.'; end if;
  if v_comp.status not in ('registration','upcoming') then raise exception 'La competición ya no está en registro.'; end if;
  if exists(select 1 from public.matches where competition_id=p_competition_id) then
    raise exception 'La competición ya tiene partidos; no se duplicará el bracket.';
  end if;

  select array_agg(team_id order by random()) into v_teams
  from public.competition_entries
  where competition_id=p_competition_id and status='registered';
  v_team_count:=coalesce(cardinality(v_teams),0);
  if v_team_count<v_comp.min_teams then raise exception 'No se alcanza el mínimo de clubes registrados.'; end if;
  if v_comp.max_teams is not null and v_team_count>v_comp.max_teams then raise exception 'Se supera el máximo de clubes.'; end if;

  while v_bracket_size<v_team_count loop
    v_bracket_size:=v_bracket_size*2;
    v_round_count:=v_round_count+1;
  end loop;

  for v_round in 1..v_round_count loop
    v_round_size:=v_bracket_size/power(2,v_round)::integer;
    insert into public.competition_rounds(competition_id,round_number,round_name,status,round_stage)
    values(p_competition_id,v_round,
      case when v_round=v_round_count then 'Final'
           when v_round=v_round_count-1 then 'Semifinales'
           else 'Eliminatoria · Ronda '||v_round end,
      'pending','knockout')
    returning id into v_round_id;

    for v_match_index in 1..v_round_size loop
      v_match_number:=v_match_number+1;
      if v_round=1 then
        v_home:=v_teams[(v_match_index-1)*2+1];
        v_away:=v_teams[(v_match_index-1)*2+2];
      else
        v_home:=null;v_away:=null;
      end if;
      insert into public.matches(
        season_id,home_team_id,away_team_id,status,competition_id,
        competition_round_id,match_number
      ) values (
        v_comp.season_id,v_home,v_away,'scheduled',p_competition_id,
        v_round_id,v_match_number
      ) returning id into v_match_id;
      insert into public.competition_bracket_links(match_id,competition_id,round_index,match_index)
      values(v_match_id,p_competition_id,v_round,v_match_index);
      v_total:=v_total+1;
    end loop;
  end loop;

  update public.competition_bracket_links src
  set next_match_id=dst.match_id,
      next_slot=case when mod(src.match_index,2)=1 then 'home' else 'away' end
  from public.competition_bracket_links dst
  where src.competition_id=p_competition_id
    and dst.competition_id=p_competition_id
    and dst.round_index=src.round_index+1
    and dst.match_index=((src.match_index+1)/2);

  update public.competitions set status='active' where id=p_competition_id;

  -- Process byes in round order. A one-sided match advances only after every feeder is resolved.
  for v_round in 1..v_round_count loop
    for v_match in
      select m.id,m.home_team_id,m.away_team_id,l.round_index
      from public.matches m
      join public.competition_bracket_links l on l.match_id=m.id
      where l.competition_id=p_competition_id and l.round_index=v_round
      order by l.match_index
    loop
      select exists(
        select 1
        from public.competition_bracket_links src
        join public.matches feeder on feeder.id=src.match_id
        where src.next_match_id=v_match.id
          and feeder.status not in ('finished','cancelled')
      ) into v_pending;

      if not v_pending and v_match.home_team_id is null and v_match.away_team_id is null then
        update public.matches set status='cancelled' where id=v_match.id;
      elsif not v_pending and ((v_match.home_team_id is null)<>(v_match.away_team_id is null)) then
        update public.matches
        set status='finished',
            winner_team_id=coalesce(v_match.home_team_id,v_match.away_team_id)
        where id=v_match.id;
      end if;
    end loop;
  end loop;

  return v_total;
end;
$$;
revoke all on function public.nexus_generate_single_elimination_bracket(uuid) from public,anon;
grant execute on function public.nexus_generate_single_elimination_bracket(uuid) to authenticated;

create or replace function public.nexus_set_competition_match_winner(
  p_match_id uuid,p_winner_team_id uuid,p_home_penalties integer,p_away_penalties integer
) returns text
language plpgsql
security definer
set search_path = public, private, pg_temp
as $$
declare v_match public.matches%rowtype;
begin
  if not private.is_nexus_admin() then raise exception 'Solo administración puede validar penales.'; end if;
  select * into v_match from public.matches where id=p_match_id for update;
  if not found then raise exception 'El partido no existe.'; end if;
  if not exists(select 1 from public.competition_rounds r where r.id=v_match.competition_round_id and r.round_stage='knockout') then
    raise exception 'El partido no pertenece a un bracket de eliminación directa.';
  end if;
  if v_match.status<>'finished' or v_match.home_team_id is null or v_match.away_team_id is null then
    raise exception 'El partido debe estar finalizado con ambos clubes.';
  end if;
  if v_match.home_goals is distinct from v_match.away_goals then
    raise exception 'Los penales solo se registran cuando el marcador termina empatado.';
  end if;
  if p_home_penalties is null or p_away_penalties is null or p_home_penalties<0 or p_away_penalties<0 or p_home_penalties=p_away_penalties then
    raise exception 'La tanda de penales debe tener un ganador.';
  end if;
  if p_winner_team_id is null or p_winner_team_id not in (v_match.home_team_id,v_match.away_team_id) then
    raise exception 'El ganador debe ser uno de los clubes del partido.';
  end if;
  if (p_home_penalties>p_away_penalties and p_winner_team_id<>v_match.home_team_id)
     or (p_away_penalties>p_home_penalties and p_winner_team_id<>v_match.away_team_id) then
    raise exception 'El ganador no coincide con el resultado de los penales.';
  end if;
  update public.matches
  set home_penalties=p_home_penalties,away_penalties=p_away_penalties,winner_team_id=p_winner_team_id
  where id=p_match_id;
  return 'Ganador de eliminatoria validado y siguiente ronda actualizada.';
end;
$$;
revoke all on function public.nexus_set_competition_match_winner(uuid,uuid,integer,integer) from public,anon;
grant execute on function public.nexus_set_competition_match_winner(uuid,uuid,integer,integer) to authenticated;

comment on table public.competition_bracket_links is 'Progression links for official single-elimination brackets; matches remain the canonical result records.';
