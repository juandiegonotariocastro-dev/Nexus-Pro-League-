-- NEXUS PRO LEAGUE official Cartas Nexus pack pricing.
-- Champion rewards are handled by the existing idempotent
-- private.nexus_award_league_champion_fichas() trigger/function.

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
  select 1 from public.nexus_card_packs p
  where p.edition_id = e.id and p.cards_per_pack = v.cards_per_pack
);
