-- NEXUS PRO LEAGUE: Fichas Nexus rewards and official card-pack prices.
-- League champions only: 200 credits for every current team member, including coaches.
-- Relampago tournaments are intentionally excluded; they do not use nexus_league_seasons.

create table if not exists public.nexus_league_champion_rewards (
  id uuid primary key default gen_random_uuid(),
  nexus_league_season_id uuid not null references public.nexus_league_seasons(id) on delete restrict,
  team_id uuid not null references public.teams(id) on delete restrict,
  profile_id uuid not null references public.profiles(id) on delete restrict,
  amount bigint not null default 200 check (amount = 200),
  created_at timestamptz not null default now(),
  unique (nexus_league_season_id, profile_id)
);

alter table public.nexus_league_champion_rewards enable row level security;
revoke all on public.nexus_league_champion_rewards from anon, authenticated;

create or replace function private.nexus_award_league_champion_tokens()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public, private
as $function$
declare
  v_comp public.competitions%rowtype;
  v_member record;
  v_reward_id uuid;
begin
  if new.status is distinct from 'finished' or new.champion_team_id is null then
    return new;
  end if;

  if tg_op = 'UPDATE'
     and old.status = 'finished'
     and old.champion_team_id is not distinct from new.champion_team_id then
    return new;
  end if;

  -- Only official Nexus leagues award tokens. Relampago competitions never enter
  -- nexus_league_seasons and competitions without nexus_league_key are excluded.
  select c.* into v_comp
  from public.competitions c
  where c.id = new.competition_id
    and c.nexus_league_key is not null;

  if not found then
    return new;
  end if;

  for v_member in
    select distinct tm.profile_id
    from public.team_members tm
    where tm.team_id = new.champion_team_id
      and tm.profile_id is not null
  loop
    v_reward_id := null;

    insert into public.nexus_league_champion_rewards
      (nexus_league_season_id, team_id, profile_id, amount)
    values (new.id, new.champion_team_id, v_member.profile_id, 200)
    on conflict (nexus_league_season_id, profile_id) do nothing
    returning id into v_reward_id;

    if v_reward_id is not null then
      insert into public.nexus_card_wallets(profile_id, balance)
      values (v_member.profile_id, 0)
      on conflict (profile_id) do nothing;

      update public.nexus_card_wallets
      set balance = balance + 200,
          updated_at = now()
      where profile_id = v_member.profile_id;

      insert into public.nexus_card_credit_ledger
        (profile_id, delta, reason, actor_profile_id)
      values (
        v_member.profile_id,
        200,
        'Premio por campeonato de Liga Nexus: ' || coalesce(v_comp.name, new.season_label),
        null
      );
    end if;
  end loop;

  return new;
end;
$function$;

drop trigger if exists nexus_league_champion_token_award
  on public.nexus_league_seasons;

create trigger nexus_league_champion_token_award
after insert or update on public.nexus_league_seasons
for each row
execute function private.nexus_award_league_champion_tokens();

-- Official offers: 1 card for 500, 5 cards for 800, 10 cards for 1,300.
update public.nexus_card_packs
set name = 'Sobre individual',
    description = '1 carta · 500 Fichas Nexus',
    price_credits = 500
where cards_per_pack = 1;

update public.nexus_card_packs
set name = 'Paquete de 5 sobres',
    description = '5 cartas · 800 Fichas Nexus',
    price_credits = 800
where cards_per_pack = 5;

update public.nexus_card_packs
set name = 'Paquete de 10 sobres',
    description = '10 cartas · 1,300 Fichas Nexus',
    price_credits = 1300
where cards_per_pack = 10;

-- Ensure every edition has all three official pack options. The NOT EXISTS checks
-- keep this migration safe to rerun and avoid duplicate offers per edition/size.
insert into public.nexus_card_packs
  (edition_id, name, description, price_credits, cards_per_pack, rarity_weights, is_active)
select e.id, v.pack_name, v.pack_description, v.price_credits, v.cards_per_pack,
       '{"gold":8,"elite":2,"normal":70,"silver":20}'::jsonb, true
from public.nexus_card_editions e
cross join (values
  ('Sobre individual', '1 carta · 500 Fichas Nexus', 500, 1::smallint),
  ('Paquete de 5 sobres', '5 cartas · 800 Fichas Nexus', 800, 5::smallint),
  ('Paquete de 10 sobres', '10 cartas · 1,300 Fichas Nexus', 1300, 10::smallint)
) as v(pack_name, pack_description, price_credits, cards_per_pack)
where not exists (
  select 1
  from public.nexus_card_packs p
  where p.edition_id = e.id
    and p.cards_per_pack = v.cards_per_pack
);

comment on table public.nexus_league_champion_rewards is
  'Idempotency ledger for 200 Fichas Nexus awarded individually to every champion-team member in an official Nexus League season.';
