-- Use the platform's original idempotent league reward ledger/function.
-- Remove the duplicate reward path introduced during the first implementation pass.
drop trigger if exists nexus_league_champion_token_award on public.nexus_league_seasons;
drop function if exists private.nexus_award_league_champion_tokens();
drop table if exists public.nexus_league_champion_rewards;

-- Every current team member receives the individual 200-Ficha award.
-- This includes players, the head coach (DT), and co-coaches.
-- The existing trigger still validates that the champion is registered in
-- the official league season and the unique reward ledger prevents duplicates.
create or replace function private.nexus_award_league_champion_fichas()
returns trigger
language plpgsql
security definer
set search_path to 'pg_catalog', 'public', 'private'
as $function$
declare
  v_comp public.competitions%rowtype;
  v_member record;
  v_reward_id uuid;
begin
  if new.champion_team_id is null
     or new.champion_team_id is not distinct from old.champion_team_id then
    return new;
  end if;

  select * into v_comp
  from public.competitions
  where id = new.competition_id
  for update;

  if not found or v_comp.competition_type <> 'league'
     or v_comp.nexus_league_key is null then
    return new;
  end if;

  if not exists (
    select 1
    from public.competition_entries ce
    where ce.competition_id = new.competition_id
      and ce.season_id = new.season_id
      and ce.team_id = new.champion_team_id
      and ce.status in ('confirmed', 'registered')
  ) then
    raise exception 'El equipo campeón no está inscrito en esta temporada de Liga Nexus.';
  end if;

  for v_member in
    select distinct tm.profile_id
    from public.team_members tm
    where tm.team_id = new.champion_team_id
      and tm.profile_id is not null
      and tm.membership_role in ('player', 'head_coach', 'co_coach')
  loop
    v_reward_id := null;

    insert into private.nexus_league_ficha_rewards
      (competition_id, league_season_id, champion_team_id, profile_id, amount)
    values
      (new.competition_id, new.id, new.champion_team_id, v_member.profile_id, 200)
    on conflict (league_season_id, profile_id) do nothing
    returning id into v_reward_id;

    if v_reward_id is not null then
      insert into public.nexus_card_wallets(profile_id, balance)
      values (v_member.profile_id, 200)
      on conflict (profile_id) do update
        set balance = public.nexus_card_wallets.balance + 200,
            updated_at = now();

      insert into public.nexus_card_credit_ledger
        (profile_id, delta, reason, actor_profile_id)
      values (
        v_member.profile_id,
        200,
        'Premio de campeón de Liga Nexus · ' || coalesce(v_comp.name, 'Liga Nexus'),
        new.created_by
      );
    end if;
  end loop;

  return new;
end;
$function$;
