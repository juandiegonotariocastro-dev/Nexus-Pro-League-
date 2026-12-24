-- Keep the pre-existing canonical pack-seeding trigger only.
drop trigger if exists nexus_seed_card_pack_offers_after_edition_insert
  on public.nexus_card_editions;
drop function if exists private.nexus_seed_card_pack_offers();
