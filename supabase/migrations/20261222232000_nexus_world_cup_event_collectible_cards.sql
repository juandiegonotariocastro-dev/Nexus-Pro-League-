-- Add themed World Cup collectible variants without inventing match performance.
-- These event cards keep the player's base OVR; performance upgrades remain separately verified.
create or replace function public.nexus_seed_player_cards_for_future_editions()
returns trigger language plpgsql security definer set search_path=public,private,pg_temp as $$
begin
 insert into public.nexus_player_cards(profile_id,edition_id,card_code,edition_title_snapshot,theme_key_snapshot,visual_config_snapshot,
  card_type,rarity,overall,position,stats,source_type,is_active)
 select new.id,e.id,'BASE-'||upper(substr(replace(new.id::text,'-',''),1,12))||'-'||upper(substr(e.edition_key,1,30)),
  e.title,e.theme_key,e.visual_config,'base','normal',60,coalesce(nullif(new.primary_position,''),'MC'),'{}'::jsonb,'manual',true
 from public.nexus_card_editions e where e.status in ('active','scheduled') on conflict do nothing;

 insert into public.nexus_player_cards(profile_id,edition_id,card_code,edition_title_snapshot,theme_key_snapshot,visual_config_snapshot,
  card_type,rarity,overall,position,stats,source_type,source_ref,is_active)
 select new.id,e.id,'EVT-'||upper(substr(replace(new.id::text,'-',''),1,12))||
  case e.edition_key when 'womens-world-cup-brazil-2027' then '-WWC27' else '-WC30' end,
  e.title,e.theme_key,e.visual_config,'event','event',60,coalesce(nullif(new.primary_position,''),'MC'),'{}'::jsonb,'event',
  (case e.edition_key when 'womens-world-cup-brazil-2027' then 'nexus-womens-world-cup-brazil-2027' else 'nexus-mens-world-cup-2030' end)||':'||new.id::text,true
 from public.nexus_card_editions e where e.edition_key in ('womens-world-cup-brazil-2027','mens-world-cup-2030')
 on conflict do nothing;
 return new;
end;
$$;

insert into public.nexus_player_cards(profile_id,edition_id,card_code,edition_title_snapshot,theme_key_snapshot,visual_config_snapshot,
 card_type,rarity,overall,position,stats,source_type,source_ref,is_active)
select p.id,e.id,'EVT-'||upper(substr(replace(p.id::text,'-',''),1,12))||
 case e.edition_key when 'womens-world-cup-brazil-2027' then '-WWC27' else '-WC30' end,
 e.title,e.theme_key,e.visual_config,'event','event',60,coalesce(nullif(p.primary_position,''),'MC'),'{}'::jsonb,'event',
 (case e.edition_key when 'womens-world-cup-brazil-2027' then 'nexus-womens-world-cup-brazil-2027' else 'nexus-mens-world-cup-2030' end)||':'||new.id::text,true
from public.profiles p cross join public.nexus_card_editions e
where e.edition_key in ('womens-world-cup-brazil-2027','mens-world-cup-2030')
and not exists(select 1 from public.nexus_player_cards c where c.profile_id=p.id and c.edition_id=e.id and c.card_type='event')
on conflict do nothing;

update public.nexus_card_packs p set rarity_weights='{"normal":85,"event":15}'::jsonb
from public.nexus_card_editions e where p.edition_id=e.id
and e.edition_key in ('womens-world-cup-brazil-2027','mens-world-cup-2030');
