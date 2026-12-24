-- Automatically create the three official Fichas Nexus offers for every new card edition.
create or replace function private.nexus_seed_card_pack_offers()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public, private
as $function$
begin
  insert into public.nexus_card_packs
    (edition_id, name, description, price_credits, cards_per_pack, rarity_weights, is_active)
  select new.id, v.pack_name, v.pack_description, v.price_credits, v.cards_per_pack,
         '{"gold":8,"elite":2,"normal":70,"silver":20}'::jsonb, true
  from (values
    ('Sobre individual', '1 carta · 500 Fichas Nexus', 500, 1::smallint),
    ('Paquete de 5 sobres', '5 cartas · 800 Fichas Nexus', 800, 5::smallint),
    ('Paquete de 10 sobres', '10 cartas · 1,300 Fichas Nexus', 1300, 10::smallint)
  ) as v(pack_name, pack_description, price_credits, cards_per_pack)
  where not exists (
    select 1 from public.nexus_card_packs p
    where p.edition_id = new.id and p.cards_per_pack = v.cards_per_pack
  );
  return new;
end;
$function$;

drop trigger if exists nexus_seed_card_pack_offers_after_edition_insert
  on public.nexus_card_editions;

create trigger nexus_seed_card_pack_offers_after_edition_insert
after insert on public.nexus_card_editions
for each row
execute function private.nexus_seed_card_pack_offers();
