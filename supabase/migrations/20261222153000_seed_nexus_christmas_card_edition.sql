-- Seed the active December theme so Card Collection is usable on first release.
insert into public.nexus_card_editions(edition_key,title,theme_key,description,starts_at,ends_at,status,visual_config)
values(
  'christmas-2026',
  'Christmas Edition 2026',
  'npl-theme-christmas',
  'Primera edición de colección de NEXUS, vinculada a la temática navideña de diciembre de 2026.',
  '2026-12-01 00:00:00-06',
  '2027-01-01 00:00:00-06',
  'active',
  '{"accent":"holiday","season":"christmas","year":2026}'::jsonb
)
on conflict(edition_key) do update set
  title=excluded.title,
  theme_key=excluded.theme_key,
  description=excluded.description,
  starts_at=excluded.starts_at,
  ends_at=excluded.ends_at,
  status='active',
  visual_config=excluded.visual_config;

insert into public.nexus_player_cards(
  profile_id,edition_id,card_code,edition_title_snapshot,theme_key_snapshot,visual_config_snapshot,
  card_type,rarity,overall,position,stats,source_type,is_active
)
select
  p.id,e.id,
  'BASE-'||upper(substr(replace(p.id::text,'-',''),1,12))||'-XMAS26',
  e.title,e.theme_key,e.visual_config,
  'base','normal',60,coalesce(nullif(p.primary_position,''),'MC'),'{}'::jsonb,'manual',true
from public.profiles p
cross join public.nexus_card_editions e
where e.edition_key='christmas-2026'
  and not exists(select 1 from public.nexus_player_cards c where c.profile_id=p.id and c.edition_id=e.id and c.card_type='base')
on conflict do nothing;

insert into public.nexus_card_packs(edition_id,name,description,price_credits,cards_per_pack,rarity_weights,starts_at,ends_at,is_active)
select e.id,'Sobre de Inicio · Christmas Edition',
  'Un sobre de bienvenida con una carta de jugador de NEXUS. Las probabilidades reflejan las cartas disponibles en esta edición.',
  100,1,'{"normal":100}'::jsonb,
  '2026-12-01 00:00:00-06','2027-01-01 00:00:00-06',true
from public.nexus_card_editions e
where e.edition_key='christmas-2026'
  and not exists(select 1 from public.nexus_card_packs p where p.edition_id=e.id and p.name='Sobre de Inicio · Christmas Edition');