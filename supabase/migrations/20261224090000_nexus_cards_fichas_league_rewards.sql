-- Nexus Cards economy: Fichas Nexus, fixed pack prices and League champion rewards.
-- Apply to QA first; production deployment remains a separate authorized step.

-- Normalize existing pack catalog to the approved offers.
update public.nexus_card_packs
set price_credits = case cards_per_pack
  when 1 then 500
  when 5 then 800
  when 10 then 1300
  else price_credits
end,
is_active = case when cards_per_pack in (1,5,10) then is_active else false end;

alter table public.nexus_card_packs
  drop constraint if exists nexus_card_packs_fichas_price_check;
alter table public.nexus_card_packs
  add constraint nexus_card_packs_fichas_price_check
  check (
    (cards_per_pack = 1 and price_credits = 500)
    or (cards_per_pack = 5 and price_credits = 800)
    or (cards_per_pack = 10 and price_credits = 1300)
  );

-- Every edition receives the three fixed pack offers.
create or replace function private.nexus_seed_fichas_packs_for_edition()
returns trigger
language plpgsql
security definer
set search_path = 'pg_catalog','public','private'
as $$
begin
  insert into public.nexus_card_packs
    (edition_id,name,description,price_credits,cards_per_pack,rarity_weights,is_active)
  values
    (new.id,'Sobre Nexus','1 carta · 500 Fichas Nexus',500,1,
      '{"gold":8,"elite":2,"normal":70,"silver":20}'::jsonb,true),
    (new.id,'Paquete Nexus x5','5 cartas · 800 Fichas Nexus',800,5,
      '{"gold":8,"elite":2,"normal":70,"silver":20}'::jsonb,true),
    (new.id,'Paquete Nexus x10','10 cartas · 1,300 Fichas Nexus',1300,10,
      '{"gold":8,"elite":2,"normal":70,"silver":20}'::jsonb,true)
  on conflict do nothing;
  return new;
end;
$$;

drop trigger if exists nexus_seed_fichas_packs_after_edition on public.nexus_card_editions;
create trigger nexus_seed_fichas_packs_after_edition
after insert on public.nexus_card_editions
for each row execute function private.nexus_seed_fichas_packs_for_edition();

-- Backfill the three offers for editions that already exist.
insert into public.nexus_card_packs
  (edition_id,name,description,price_credits,cards_per_pack,rarity_weights,is_active)
select e.id,p.name,p.description,p.price,p.cards,p.weights,true
from public.nexus_card_editions e
cross join (values
  ('Sobre Nexus','1 carta · 500 Fichas Nexus',500,1,'{"gold":8,"elite":2,"normal":70,"silver":20}'::jsonb),
  ('Paquete Nexus x5','5 cartas · 800 Fichas Nexus',800,5,'{"gold":8,"elite":2,"normal":70,"silver":20}'::jsonb),
  ('Paquete Nexus x10','10 cartas · 1,300 Fichas Nexus',1300,10,'{"gold":8,"elite":2,"normal":70,"silver":20}'::jsonb)
) as p(name,description,price,cards,weights)
where not exists (
  select 1 from public.nexus_card_packs existing
  where existing.edition_id=e.id and existing.cards_per_pack=p.cards
);

-- Exactly-once record for each player/coach reward in each official league season.
create table if not exists private.nexus_league_ficha_rewards (
  id uuid primary key default gen_random_uuid(),
  competition_id uuid not null references public.competitions(id) on delete cascade,
  league_season_id uuid not null references public.nexus_league_seasons(id) on delete cascade,
  champion_team_id uuid not null references public.teams(id) on delete cascade,
  profile_id uuid not null references public.profiles(id) on delete cascade,
  amount bigint not null default 200 check (amount = 200),
  awarded_at timestamptz not null default now(),
  unique (league_season_id, profile_id)
);
revoke all on private.nexus_league_ficha_rewards from public, anon, authenticated;

create or replace function private.nexus_award_league_champion_fichas()
returns trigger
language plpgsql
security definer
set search_path = 'pg_catalog','public','private'
as $$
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

  -- Relámpagos/Night Sessions and any non-league competition never award fichas.
  if not found or v_comp.competition_type <> 'league' then
    return new;
  end if;

  -- Only a team registered in this exact official league season is eligible.
  if not exists (
    select 1 from public.competition_entries ce
    where ce.competition_id = new.competition_id
      and ce.season_id = new.season_id
      and ce.team_id = new.champion_team_id
      and ce.status in ('confirmed','registered')
  ) then
    raise exception 'El equipo campeón no está inscrito en esta temporada de Liga Nexus.';
  end if;

  for v_member in
    select distinct tm.profile_id
    from public.team_members tm
    where tm.team_id = new.champion_team_id
      and tm.membership_role in ('player','head_coach')
  loop
    insert into private.nexus_league_ficha_rewards
      (competition_id,league_season_id,champion_team_id,profile_id,amount)
    values (new.competition_id,new.id,new.champion_team_id,v_member.profile_id,200)
    on conflict (league_season_id,profile_id) do nothing
    returning id into v_reward_id;

    if v_reward_id is not null then
      insert into public.nexus_card_wallets(profile_id,balance)
      values(v_member.profile_id,200)
      on conflict(profile_id) do update
        set balance = public.nexus_card_wallets.balance + 200,
            updated_at = now();

      insert into public.nexus_card_credit_ledger
        (profile_id,delta,reason,actor_profile_id)
      values
        (v_member.profile_id,200,
         'Premio de campeón de Liga Nexus · '||coalesce(v_comp.name,'Liga Nexus'),
         new.created_by);
    end if;
    v_reward_id := null;
  end loop;

  return new;
end;
$$;

drop trigger if exists nexus_league_champion_fichas_award on public.nexus_league_seasons;
create trigger nexus_league_champion_fichas_award
after update of champion_team_id on public.nexus_league_seasons
for each row execute function private.nexus_award_league_champion_fichas();

-- Keep the pack-opening RPC aligned with the Fichas Nexus terminology and approved pricing.
create or replace function private.nexus_open_card_pack(p_pack_id uuid)
returns table(opening_id uuid, inventory_id uuid, player_card_id uuid, card_code text, card_rarity text, represented_player_id uuid)
language plpgsql
security definer
set search_path to 'public','private','pg_temp'
as $function$
declare
  v_user uuid:=auth.uid();
  v_pack public.nexus_card_packs%rowtype;
  v_wallet bigint;
  v_total numeric;
  v_roll numeric;
  v_weight record;
  v_selected text;
  v_card public.nexus_player_cards%rowtype;
  v_opening uuid;
  v_inventory uuid;
  v_i integer;
begin
  if v_user is null then raise exception 'Debes iniciar sesión para abrir sobres.'; end if;
  select * into v_pack from public.nexus_card_packs where id=p_pack_id and is_active
    and (starts_at is null or starts_at<=now()) and (ends_at is null or ends_at>now());
  if not found then raise exception 'Este sobre no está disponible.'; end if;
  if not ((v_pack.cards_per_pack=1 and v_pack.price_credits=500)
       or (v_pack.cards_per_pack=5 and v_pack.price_credits=800)
       or (v_pack.cards_per_pack=10 and v_pack.price_credits=1300)) then
    raise exception 'El precio de este sobre no corresponde a las ofertas oficiales de Fichas Nexus.';
  end if;
  insert into public.nexus_card_wallets(profile_id,balance) values(v_user,0) on conflict(profile_id) do nothing;
  select w.balance into v_wallet from public.nexus_card_wallets w where w.profile_id=v_user for update;
  if v_wallet<v_pack.price_credits then raise exception 'No tienes suficientes Fichas Nexus.'; end if;
  select coalesce(sum(w.value::numeric),0) into v_total from jsonb_each_text(v_pack.rarity_weights) w
    where w.value::numeric>0 and exists(select 1 from public.nexus_player_cards c where c.edition_id=v_pack.edition_id and c.rarity=w.key and c.is_active);
  if coalesce(v_total,0)<=0 then raise exception 'Las probabilidades de este sobre no están configuradas.'; end if;
  update public.nexus_card_wallets w set balance=w.balance-v_pack.price_credits,updated_at=now() where w.profile_id=v_user;
  insert into public.nexus_card_pack_openings(profile_id,pack_id,total_cost,cards_awarded)
    values(v_user,p_pack_id,v_pack.price_credits,v_pack.cards_per_pack) returning id into v_opening;
  if v_pack.price_credits>0 then
    insert into public.nexus_card_credit_ledger(profile_id,delta,reason,actor_profile_id)
    values(v_user,-v_pack.price_credits,'Apertura de sobre: '||v_pack.name,v_user);
  end if;
  for v_i in 1..v_pack.cards_per_pack loop
    v_roll:=random()*v_total;v_selected:=null;
    for v_weight in select w.key,w.value::numeric as weight from jsonb_each_text(v_pack.rarity_weights) w
      where w.value::numeric>0 and exists(select 1 from public.nexus_player_cards c where c.edition_id=v_pack.edition_id and c.rarity=w.key and c.is_active) loop
      v_roll:=v_roll-v_weight.weight;
      if v_roll<=0 then v_selected:=v_weight.key;exit;end if;
    end loop;
    select * into v_card from public.nexus_player_cards c
      where c.edition_id=v_pack.edition_id and c.rarity=v_selected and c.is_active
      order by random() limit 1;
    if not found then raise exception 'No hay cartas disponibles para la rareza % de este sobre.',v_selected; end if;
    insert into public.nexus_card_inventory(owner_profile_id,player_card_id,acquired_via)
      values(v_user,v_card.id,'pack') returning id into v_inventory;
    insert into public.nexus_card_ownership_history(inventory_id,previous_owner_id,new_owner_id,transfer_type)
      values(v_inventory,null,v_user,'pack');
    insert into public.nexus_card_transactions(inventory_id,buyer_profile_id,seller_profile_id,amount_credits,transaction_type)
      values(v_inventory,v_user,null,0,'pack');
    return query select v_opening,v_inventory,v_card.id,v_card.card_code,v_card.rarity,v_card.profile_id;
  end loop;
end;
$function$;

revoke all on function private.nexus_open_card_pack(uuid) from public, anon;
grant execute on function private.nexus_open_card_pack(uuid) to authenticated;
