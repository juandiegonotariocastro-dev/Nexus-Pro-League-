-- Reserve the men's FIFA World Cup theme for the 2030 tournament only.
-- FIFA's currently published tournament window is a planning baseline and may be updated.
with edition as (
 insert into public.nexus_card_editions(edition_key,title,theme_key,description,visual_config,starts_at,ends_at,status)
 values('mens-world-cup-2030','Men’s World Cup Edition 2030','npl-theme-world-cup',
  'Edición especial del Mundial masculino 2030. Ventana prevista; se ajustará al calendario final de FIFA.',
  '{}'::jsonb,'2030-06-08 00:00:00-06','2030-07-22 00:00:00-06','scheduled')
 on conflict(edition_key) do update set title=excluded.title,theme_key=excluded.theme_key,description=excluded.description,
  starts_at=excluded.starts_at,ends_at=excluded.ends_at,status='scheduled'
 returning id,edition_key,title,theme_key,visual_config,starts_at,ends_at
),
cards as (
 insert into public.nexus_player_cards(profile_id,edition_id,card_code,edition_title_snapshot,theme_key_snapshot,visual_config_snapshot,
  card_type,rarity,overall,position,stats,source_type,is_active)
 select p.id,e.id,'BASE-'||upper(substr(replace(p.id::text,'-',''),1,12))||'-'||upper(substr(e.edition_key,1,30)),
  e.title,e.theme_key,e.visual_config,'base','normal',60,coalesce(nullif(p.primary_position,''),'MC'),'{}'::jsonb,'manual',true
 from public.profiles p cross join edition e on conflict do nothing returning id
)
insert into public.nexus_card_packs(edition_id,name,description,price_credits,cards_per_pack,rarity_weights,starts_at,ends_at,is_active)
select e.id,'Sobre Mundial Masculino 2030','Sobre especial del Mundial masculino 2030 · edición limitada NEXUS.',100,1,
 '{"normal":100}'::jsonb,e.starts_at,e.ends_at,true
from edition e
where not exists(select 1 from public.nexus_card_packs p where p.edition_id=e.id and p.name='Sobre Mundial Masculino 2030');

insert into public.nexus_theme_events(event_key,title,theme_key,starts_at,ends_at,priority,timezone,source_url,description,status)
values('nexus-mens-world-cup-2030','Mundial Masculino 2030 · NEXUS PRO LEAGUE','npl-theme-world-cup',
 '2030-06-08 00:00:00-06','2030-07-22 00:00:00-06',150,'America/Mexico_City',
 'https://www.fifa.com/es/tournaments/mens/worldcup/articles/copa-mundial-de-la-fifa-2030-cuando-es-donde-clasificados-y-sedes',
 'Ventana temática basada en el calendario previsto publicado por FIFA: partidos conmemorativos del 8–9 de junio, apertura prevista el 13–14 de junio y final prevista el 21 de julio. Se ajustará si FIFA modifica el calendario.','published')
on conflict(event_key) do update set title=excluded.title,theme_key=excluded.theme_key,starts_at=excluded.starts_at,ends_at=excluded.ends_at,
 priority=excluded.priority,timezone=excluded.timezone,source_url=excluded.source_url,description=excluded.description,status='published',updated_at=now();
