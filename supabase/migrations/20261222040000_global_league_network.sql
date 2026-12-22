-- NEXUS global league network: additive schema, no existing rows or tables are modified.
create table if not exists public.nexus_leagues (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(btrim(name)) between 2 and 100),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  country_code text check (country_code is null or country_code ~ '^[A-Z]{2}$'),
  region_code text check (region_code is null or region_code in ('AFR','ASI_N','ASI_S','EUR_E','EUR_W','LATAM_N','LATAM_S','MIDDLE_EAST','N_AMERICA','OCEANIA')),
  league_type text not null default 'national' check (league_type in ('national','regional','international')),
  platform text not null default 'crossplay' check (platform in ('playstation','xbox','pc','crossplay','multi-platform')),
  crossplay boolean not null default true,
  description text,
  status text not null default 'draft' check (status in ('draft','registration','active','offseason','archived')),
  website_url text check (website_url is null or website_url ~ '^https?://'),
  rules_url text check (rules_url is null or rules_url ~ '^https?://'),
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.nexus_divisions (
  id uuid primary key default gen_random_uuid(),
  league_id uuid not null references public.nexus_leagues(id) on delete cascade,
  name text not null check (length(btrim(name)) between 1 and 80),
  tier smallint not null default 1 check (tier between 1 and 20),
  season_id uuid references public.seasons(id) on delete set null,
  competition_id uuid unique references public.competitions(id) on delete set null,
  promotion_slots smallint not null default 0 check (promotion_slots between 0 and 20),
  relegation_slots smallint not null default 0 check (relegation_slots between 0 and 20),
  status text not null default 'setup' check (status in ('setup','registration','active','completed','archived')),
  created_at timestamptz not null default now(),
  unique (league_id, name, season_id)
);

create index if not exists nexus_leagues_public_region_idx
  on public.nexus_leagues(region_code, country_code, status);
create index if not exists nexus_divisions_league_tier_idx
  on public.nexus_divisions(league_id, tier, status);
create index if not exists nexus_divisions_season_idx
  on public.nexus_divisions(season_id);

alter table public.nexus_leagues enable row level security;
alter table public.nexus_divisions enable row level security;

grant select on public.nexus_leagues, public.nexus_divisions to anon, authenticated;
grant insert, update, delete on public.nexus_leagues, public.nexus_divisions to authenticated;

drop policy if exists nexus_leagues_public_read on public.nexus_leagues;
create policy nexus_leagues_public_read on public.nexus_leagues
  for select to anon, authenticated
  using (status in ('registration','active','offseason'));

drop policy if exists nexus_leagues_admin_read on public.nexus_leagues;
create policy nexus_leagues_admin_read on public.nexus_leagues
  for select to authenticated
  using (private.is_nexus_admin());

drop policy if exists nexus_leagues_admin_insert on public.nexus_leagues;
create policy nexus_leagues_admin_insert on public.nexus_leagues
  for insert to authenticated
  with check (private.is_nexus_admin());

drop policy if exists nexus_leagues_admin_update on public.nexus_leagues;
create policy nexus_leagues_admin_update on public.nexus_leagues
  for update to authenticated
  using (private.is_nexus_admin())
  with check (private.is_nexus_admin());

drop policy if exists nexus_leagues_admin_delete on public.nexus_leagues;
create policy nexus_leagues_admin_delete on public.nexus_leagues
  for delete to authenticated
  using (private.is_nexus_admin());

drop policy if exists nexus_divisions_public_read on public.nexus_divisions;
create policy nexus_divisions_public_read on public.nexus_divisions
  for select to anon, authenticated
  using (exists (
    select 1 from public.nexus_leagues l
    where l.id = nexus_divisions.league_id
      and l.status in ('registration','active','offseason')
  ));

drop policy if exists nexus_divisions_admin_read on public.nexus_divisions;
create policy nexus_divisions_admin_read on public.nexus_divisions
  for select to authenticated
  using (private.is_nexus_admin());

drop policy if exists nexus_divisions_admin_insert on public.nexus_divisions;
create policy nexus_divisions_admin_insert on public.nexus_divisions
  for insert to authenticated
  with check (private.is_nexus_admin());

drop policy if exists nexus_divisions_admin_update on public.nexus_divisions;
create policy nexus_divisions_admin_update on public.nexus_divisions
  for update to authenticated
  using (private.is_nexus_admin())
  with check (private.is_nexus_admin());

drop policy if exists nexus_divisions_admin_delete on public.nexus_divisions;
create policy nexus_divisions_admin_delete on public.nexus_divisions
  for delete to authenticated
  using (private.is_nexus_admin());
