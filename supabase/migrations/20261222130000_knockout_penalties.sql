-- Persist knockout penalty scores and return the actual number of scheduled matches.
alter table public.matches
  add column if not exists home_penalties integer check (home_penalties is null or home_penalties between 0 and 30),
  add column if not exists away_penalties integer check (away_penalties is null or away_penalties between 0 and 30);

create or replace function public.nexus_set_competition_match_winner(
  p_match_id uuid,
  p_winner_team_id uuid,
  p_home_penalties integer,
  p_away_penalties integer
) returns text
language plpgsql
security definer
set search_path=public,private,pg_temp
as $$
declare
  v_match public.matches%rowtype;
begin
  if not private.is_nexus_admin() then raise exception 'Solo administración puede validar el desempate.'; end if;
  select * into v_match from public.matches where id=p_match_id for update;
  if not found then raise exception 'Partido no encontrado.'; end if;
  if v_match.competition_id is null or not exists(
    select 1 from public.competitions c where c.id=v_match.competition_id and c.format='single_elimination'
  ) then raise exception 'El partido no pertenece a un torneo de eliminación directa.'; end if;
  if v_match.status<>'finished' or v_match.home_goals<>v_match.away_goals then
    raise exception 'Solo se resuelven por penales los partidos finalizados y empatados.';
  end if;
  if p_home_penalties is null or p_away_penalties is null or p_home_penalties<0 or p_away_penalties<0
    or p_home_penalties=p_away_penalties then
    raise exception 'La tanda debe tener marcadores enteros distintos y no negativos.';
  end if;
  if p_winner_team_id not in (v_match.home_team_id,v_match.away_team_id) then
    raise exception 'El ganador debe ser uno de los dos clubes del partido.';
  end if;
  if (p_home_penalties>p_away_penalties and p_winner_team_id<>v_match.home_team_id)
    or (p_away_penalties>p_home_penalties and p_winner_team_id<>v_match.away_team_id) then
    raise exception 'El ganador indicado no coincide con el resultado de la tanda.';
  end if;
  if not exists(
    select 1 from public.competition_bracket_nodes n
    where n.match_id=p_match_id and n.status='awaiting_tiebreak'
  ) then raise exception 'El bracket no tiene este partido pendiente de desempate.'; end if;
  update public.matches
    set home_penalties=p_home_penalties,away_penalties=p_away_penalties,winner_team_id=p_winner_team_id
    where id=p_match_id;
  return 'Penales registrados y ganador avanzado al siguiente cruce.';
end;
$$;
revoke all on function public.nexus_set_competition_match_winner(uuid,uuid,integer,integer) from public,anon;
grant execute on function public.nexus_set_competition_match_winner(uuid,uuid,integer,integer) to authenticated;

comment on column public.matches.home_penalties is 'Penalty shootout score for knockout matches.';
comment on column public.matches.away_penalties is 'Penalty shootout score for knockout matches.';
