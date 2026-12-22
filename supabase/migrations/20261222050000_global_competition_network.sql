-- Extend the existing competitions registry for regional/international leagues.
-- This is additive: no existing table, row, result, or policy is removed.
alter table public.competitions
  add column if not exists competition_scope text not null default 'local',
  add column if not exists country_code text,
  add column if not exists region_code text,
  add column if not exists platform text not null default 'crossplay',
  add column if not exists registration_mode text not null default 'club',
  add column if not exists rules_url text,
  add column if not exists min_teams integer not null default 2,
  add column if not exists max_teams integer,
  add column if not exists parent_competition_id uuid,
  add column if not exists division_tier smallint not null default 1,
  add column if not exists promotion_slots smallint not null default 0,
  add column if not exists relegation_slots smallint not null default 0;

do $$
begin
  if not exists (select 1 from pg_constraint where conname='competitions_scope_check' and conrelid='public.competitions'::regclass) then
    alter table public.competitions add constraint competitions_scope_check
      check (competition_scope in ('local','national','regional','international'));
  end if;
  if not exists (select 1 from pg_constraint where conname='competitions_country_code_check' and conrelid='public.competitions'::regclass) then
    alter table public.competitions add constraint competitions_country_code_check
      check (country_code is null or country_code ~ '^[A-Z]{2}$');
  end if;
  if not exists (select 1 from pg_constraint where conname='competitions_platform_check' and conrelid='public.competitions'::regclass) then
    alter table public.competitions add constraint competitions_platform_check
      check (platform in ('crossplay','playstation','xbox','pc','multi-platform'));
  end if;
  if not exists (select 1 from pg_constraint where conname='competitions_registration_mode_check' and conrelid='public.competitions'::regclass) then
    alter table public.competitions add constraint competitions_registration_mode_check
      check (registration_mode in ('club','byot','draft','invite'));
  end if;
  if not exists (select 1 from pg_constraint where conname='competitions_team_limits_check' and conrelid='public.competitions'::regclass) then
    alter table public.competitions add constraint competitions_team_limits_check
      check (min_teams >= 2 and (max_teams is null or max_teams >= min_teams));
  end if;
  if not exists (select 1 from pg_constraint where conname='competitions_division_tier_check' and conrelid='public.competitions'::regclass) then
    alter table public.competitions add constraint competitions_division_tier_check
      check (division_tier between 1 and 20 and promotion_slots between 0 and 20 and relegation_slots between 0 and 20);
  end if;
  if not exists (select 1 from pg_constraint where conname='competitions_parent_competition_fk' and conrelid='public.competitions'::regclass) then
    alter table public.competitions add constraint competitions_parent_competition_fk
      foreign key (parent_competition_id) references public.competitions(id) on delete set null;
  end if;
end $$;

create index if not exists competitions_global_directory_idx
  on public.competitions(competition_scope, region_code, country_code, status);
create index if not exists competitions_parent_divisions_idx
  on public.competitions(parent_competition_id, division_tier);

create or replace function public.nexus_create_global_competition(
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
  p_team_ids uuid[]
) returns uuid
language plpgsql
security definer
set search_path = public, private, pg_temp
as $$
declare
  v_competition_id uuid;
  v_team_count integer;
begin
  if not private.is_nexus_admin() then
    raise exception 'Solo administración puede crear competiciones.';
  end if;

  if nullif(btrim(p_name), '') is null or length(btrim(p_name)) > 120 then
    raise exception 'El nombre de la competición es obligatorio (máximo 120 caracteres).';
  end if;
  if p_competition_type not in ('league','cup','byot','draft','qualifier','night_session','midnight_session') then
    raise exception 'Tipo de competición no válido.';
  end if;
  if p_scope not in ('local','national','regional','international') then
    raise exception 'Ámbito de competición no válido.';
  end if;
  if p_platform not in ('crossplay','playstation','xbox','pc','multi-platform') then
    raise exception 'Plataforma no válida.';
  end if;
  if p_registration_mode not in ('club','byot','draft','invite') then
    raise exception 'Modalidad de inscripción no válida.';
  end if;
  if p_format not in ('groups','single_elimination','double_elimination','league','round_robin','swiss') then
    raise exception 'Formato de competición no válido.';
  end if;
  if p_min_teams is null or p_min_teams < 2 or (p_max_teams is not null and p_max_teams < p_min_teams) then
    raise exception 'Los límites de equipos no son válidos.';
  end if;
  if p_country_code is not null and upper(p_country_code) !~ '^[A-Z]{2}$' then
    raise exception 'El código de país debe ser ISO de dos letras.';
  end if;
  if p_rules_url is not null and p_rules_url !~ '^https?://' then
    raise exception 'El enlace del reglamento debe ser una URL http o https.';
  end if;
  if p_parent_competition_id is not null and not exists (
    select 1 from public.competitions c where c.id=p_parent_competition_id
  ) then
    raise exception 'La competición principal seleccionada no existe.';
  end if;

  select count(distinct x) into v_team_count
  from unnest(coalesce(p_team_ids, array[]::uuid[])) as x;
  if v_team_count < p_min_teams then
    raise exception 'Selecciona al menos % equipos.', p_min_teams;
  end if;
  if p_max_teams is not null and v_team_count > p_max_teams then
    raise exception 'Esta competición admite como máximo % equipos.', p_max_teams;
  end if;
  if exists (
    select 1
    from unnest(coalesce(p_team_ids, array[]::uuid[])) as chosen(id)
    left join public.teams t on t.id=chosen.id
    where t.id is null or coalesce(t.approval_status,'approved') <> 'approved'
  ) then
    raise exception 'Solo se pueden inscribir clubes existentes y aprobados.';
  end if;

  insert into public.competitions(
    name, competition_type, game_version, format, group_matches, status,
    random_draw, start_date, season_id, competition_scope, country_code,
    region_code, platform, registration_mode, rules_url, min_teams, max_teams,
    parent_competition_id, division_tier, promotion_slots, relegation_slots
  ) values (
    btrim(p_name), p_competition_type, coalesce(nullif(btrim(p_game_version),''),'Clubes Pro'),
    p_format, 3, 'registration', true, p_start_date, p_season_id, p_scope,
    nullif(upper(btrim(p_country_code)),''), nullif(upper(btrim(p_region_code)),''),
    p_platform, p_registration_mode, nullif(btrim(p_rules_url),''),
    p_min_teams, p_max_teams, p_parent_competition_id,
    coalesce(p_division_tier,1), coalesce(p_promotion_slots,0), coalesce(p_relegation_slots,0)
  ) returning id into v_competition_id;

  insert into public.competition_entries(competition_id, team_id, status)
  select v_competition_id, chosen.id, 'registered'
  from (select distinct unnest(coalesce(p_team_ids,array[]::uuid[])) as id) chosen;

  return v_competition_id;
end;
$$;

revoke all on function public.nexus_create_global_competition(text,text,text,text,text,text,text,text,text,text,timestamptz,uuid,integer,integer,uuid,smallint,smallint,smallint,uuid[]) from public, anon;
grant execute on function public.nexus_create_global_competition(text,text,text,text,text,text,text,text,text,text,timestamptz,uuid,integer,integer,uuid,smallint,smallint,smallint,uuid[]) to authenticated;
