-- Bridge the competition champion recorded by the playoff engine to its official Nexus league season.
create or replace function private.nexus_sync_competition_champion_to_league_season()
returns trigger
language plpgsql
security definer
set search_path = 'pg_catalog','public','private'
as $$
begin
  if new.competition_type <> 'league'
     or new.nexus_league_key is null
     or new.champion_team_id is null
     or new.champion_team_id is not distinct from old.champion_team_id then
    return new;
  end if;

  update public.nexus_league_seasons
  set champion_team_id = new.champion_team_id,
      status = 'finished'
  where competition_id = new.id
    and (new.season_id is null or season_id = new.season_id)
    and status in ('registration','active')
    and champion_team_id is distinct from new.champion_team_id;

  return new;
end;
$$;

drop trigger if exists nexus_sync_league_champion_fichas on public.competitions;
create trigger nexus_sync_league_champion_fichas
after update of champion_team_id on public.competitions
for each row execute function private.nexus_sync_competition_champion_to_league_season();
