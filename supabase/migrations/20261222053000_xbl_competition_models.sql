-- XBL-inspired competition policies are stored as structured rules, without creating fictitious XBL events.
alter table public.competitions
  add column if not exists competition_policy jsonb not null default '{}'::jsonb;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname='competitions_policy_object_check'
      and conrelid='public.competitions'::regclass
  ) then
    alter table public.competitions
      add constraint competitions_policy_object_check
      check (jsonb_typeof(competition_policy)='object');
  end if;
end $$;

create or replace function public.nexus_create_global_competition_with_policy(
  p_name text,
  p_competition_type text,
  p_game_version text,
  p_format text,
  p_scope text,
  p_country_code text,
  p_region_code text,
  p_platform text,
  p_registration_mode text,
  p_rules_url text,
  p_start_date timestamptz,
  p_season_id uuid,
  p_min_teams integer,
  p_max_teams integer,
  p_parent_competition_id uuid,
  p_division_tier smallint,
  p_promotion_slots smallint,
  p_relegation_slots smallint,
  p_team_ids uuid[],
  p_policy jsonb
) returns uuid
language plpgsql
security definer
set search_path = public, private, pg_temp
as $$
declare
  v_competition_id uuid;
  v_policy jsonb := coalesce(p_policy, '{}'::jsonb);
  v_source_url text;
begin
  if not private.is_nexus_admin() then
    raise exception 'Solo administración puede crear competiciones.';
  end if;
  if jsonb_typeof(v_policy) <> 'object' then
    raise exception 'La política de competición debe ser un objeto JSON.';
  end if;

  v_source_url := nullif(v_policy->>'source_url','');
  if v_source_url is not null and v_source_url !~ '^https://' then
    raise exception 'La fuente de referencia debe usar HTTPS.';
  end if;

  v_competition_id := public.nexus_create_global_competition(
    p_name,p_competition_type,p_game_version,p_format,p_scope,p_country_code,
    p_region_code,p_platform,p_registration_mode,p_rules_url,p_start_date,
    p_season_id,p_min_teams,p_max_teams,p_parent_competition_id,p_division_tier,
    p_promotion_slots,p_relegation_slots,p_team_ids
  );

  update public.competitions
  set competition_policy=v_policy
  where id=v_competition_id;

  return v_competition_id;
end;
$$;

revoke all on function public.nexus_create_global_competition_with_policy(
  text,text,text,text,text,text,text,text,text,text,timestamptz,uuid,integer,
  integer,uuid,smallint,smallint,smallint,uuid[],jsonb
) from public, anon;
grant execute on function public.nexus_create_global_competition_with_policy(
  text,text,text,text,text,text,text,text,text,text,timestamptz,uuid,integer,
  integer,uuid,smallint,smallint,smallint,uuid[],jsonb
) to authenticated;

-- For XBL-style league rounds, each pairing receives four scheduled matches:
-- two matchdays, each with a home-and-away leg. The existing generator remains
-- unchanged for all other competitions and formats.
create or replace function public.nexus_generate_global_competition_schedule_with_policy(
  p_competition_id uuid
) returns integer
language plpgsql
security definer
set search_path = public, private, pg_temp
as $$
declare
  v_comp public.competitions%rowtype;
  v_base_count integer;
  v_base_rounds integer;
  v_added integer := 0;
  v_copy integer;
  v_round record;
  v_match record;
  v_new_round_id uuid;
  v_next_round integer;
  v_next_match integer;
begin
  if not private.is_nexus_admin() then
    raise exception 'Solo administración puede generar calendarios.';
  end if;

  select * into v_comp
  from public.competitions
  where id=p_competition_id
  for update;
  if not found then raise exception 'La competición no existe.'; end if;

  v_base_count := public.nexus_generate_global_competition_schedule(p_competition_id);

  if coalesce((v_comp.competition_policy #>> '{schedule,matches_per_pair_per_week}')::integer, 1) = 4 then
    select coalesce(max(round_number),0), coalesce(max(match_number),0)
      into v_base_rounds, v_next_match
    from public.competition_rounds r
    left join public.matches m on m.competition_round_id=r.id
    where r.competition_id=p_competition_id;

    v_next_round := v_base_rounds;
    for v_copy in 1..3 loop
      for v_round in
        select * from public.competition_rounds
        where competition_id=p_competition_id and round_number<=v_base_rounds
        order by round_number
      loop
        v_next_round := v_next_round + 1;
        insert into public.competition_rounds(
          competition_id,round_number,round_name,status,round_stage
        ) values (
          p_competition_id,v_next_round,
          v_round.round_name||' · Sesión adicional '||v_copy,
          'pending',v_round.round_stage
        ) returning id into v_new_round_id;

        for v_match in
          select * from public.matches
          where competition_round_id=v_round.id
          order by match_number
        loop
          v_next_match := v_next_match + 1;
          if mod(v_copy,2)=1 then
            insert into public.matches(
              season_id,home_team_id,away_team_id,status,competition_id,
              competition_group_id,competition_round_id,match_number
            ) values (
              v_match.season_id,v_match.away_team_id,v_match.home_team_id,
              'scheduled',p_competition_id,v_match.competition_group_id,
              v_new_round_id,v_next_match
            );
          else
            insert into public.matches(
              season_id,home_team_id,away_team_id,status,competition_id,
              competition_group_id,competition_round_id,match_number
            ) values (
              v_match.season_id,v_match.home_team_id,v_match.away_team_id,
              'scheduled',p_competition_id,v_match.competition_group_id,
              v_new_round_id,v_next_match
            );
          end if;
          v_added := v_added + 1;
        end loop;
      end loop;
    end loop;
  end if;

  return v_base_count + v_added;
end;
$$;

revoke all on function public.nexus_generate_global_competition_schedule_with_policy(uuid) from public, anon;
grant execute on function public.nexus_generate_global_competition_schedule_with_policy(uuid) to authenticated;
