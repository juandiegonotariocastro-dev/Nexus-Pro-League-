create or replace function public.nexus_generate_league_fixtures(p_season_id uuid)
returns integer
language plpgsql
security invoker
set search_path = pg_catalog, public, private
as $$
declare
  v_team_ids uuid[];
  v_n integer;
  v_round integer;
  v_i integer;
  v_pos_a integer;
  v_pos_b integer;
  v_team_a uuid;
  v_team_b uuid;
  v_home uuid;
  v_away uuid;
  v_fixture_id uuid;
  v_match_id uuid;
  v_count integer := 0;
begin
  if auth.uid() is null or not private.is_nexus_admin() then
    raise exception 'Solo el administrador de NEXUS puede generar el calendario.';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(p_season_id::text, 9842));
  perform 1 from public.seasons s where s.id=p_season_id for update;
  if not found then raise exception 'La temporada indicada no existe.'; end if;
  if exists(select 1 from public.league_fixtures f where f.season_id=p_season_id) then
    raise exception 'Esta temporada ya tiene calendario. No se duplicará ni sobrescribirá.';
  end if;

  select coalesce(array_agg(t.id order by t.id), array[]::uuid[])
    into v_team_ids from public.teams t;
  v_n := cardinality(v_team_ids);
  if v_n < 2 then raise exception 'Se necesitan al menos dos equipos para generar el calendario.'; end if;
  if mod(v_n,2)=1 then
    v_team_ids := array_append(v_team_ids, null::uuid);
    v_n := v_n+1;
  end if;

  -- Circle-method round robin: every team plays at most once per round.
  for v_round in 0..(v_n-2) loop
    for v_i in 0..((v_n/2)-1) loop
      v_pos_a := v_i;
      v_pos_b := v_n-1-v_i;
      if v_pos_a=0 then
        v_team_a := v_team_ids[1];
      else
        v_team_a := v_team_ids[((v_pos_a-1+v_round) % (v_n-1))+2];
      end if;
      if v_pos_b=0 then
        v_team_b := v_team_ids[1];
      else
        v_team_b := v_team_ids[((v_pos_b-1+v_round) % (v_n-1))+2];
      end if;
      if v_team_a is not null and v_team_b is not null then
        if mod(v_round+v_i,2)=0 then v_home:=v_team_a;v_away:=v_team_b;
        else v_home:=v_team_b;v_away:=v_team_a; end if;

        insert into public.league_fixtures(season_id,home_team_id,away_team_id,leg,round_number,status)
        values(p_season_id,v_home,v_away,1,v_round+1,'pending')
        returning id into v_fixture_id;
        insert into public.matches(season_id,home_team_id,away_team_id,home_goals,away_goals,status)
        values(p_season_id,v_home,v_away,0,0,'scheduled')
        returning id into v_match_id;
        update public.league_fixtures set match_id=v_match_id where id=v_fixture_id;
        v_count:=v_count+1;

        insert into public.league_fixtures(season_id,home_team_id,away_team_id,leg,round_number,status)
        values(p_season_id,v_away,v_home,2,v_round+1+(v_n-1), 'pending')
        returning id into v_fixture_id;
        insert into public.matches(season_id,home_team_id,away_team_id,home_goals,away_goals,status)
        values(p_season_id,v_away,v_home,0,0,'scheduled')
        returning id into v_match_id;
        update public.league_fixtures set match_id=v_match_id where id=v_fixture_id;
        v_count:=v_count+1;
      end if;
    end loop;
  end loop;
  return v_count;
end;
$$;
