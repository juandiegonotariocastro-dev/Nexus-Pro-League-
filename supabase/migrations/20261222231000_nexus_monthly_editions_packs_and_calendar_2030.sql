-- Monthly themes and packs for 2030. The men's World Cup edition/event overrides June/July.
with months as (select generate_series(1,12) as m),
schedule as (
 select
  case when m=6 then 'summer-cup-june' when m=7 then 'summer-cup-july' when m=8 then 'summer-cup-august'
   else case m when 1 then 'winter' when 2 then 'valentines' when 3 then 'spring' when 4 then 'champions-road'
    when 5 then 'champions-final' when 9 then 'new-season' when 10 then 'halloween' when 11 then 'legends' when 12 then 'christmas' end end as slug,
  case m when 1 then 'Winter' when 2 then 'Valentine' when 3 then 'Spring' when 4 then 'Road to Champions'
   when 5 then 'Champions Final' when 6 then 'Summer Cup' when 7 then 'Summer Cup' when 8 then 'Summer Cup'
   when 9 then 'New Season' when 10 then 'Halloween' when 11 then 'Legends' when 12 then 'Christmas' end as label,
  case m when 1 then 'npl-theme-winter' when 2 then 'npl-theme-valentines' when 3 then 'npl-theme-spring'
   when 4 then 'npl-theme-champions-road' when 5 then 'npl-theme-champions-final' when 6 then 'npl-theme-summer-cup'
   when 7 then 'npl-theme-summer-cup' when 8 then 'npl-theme-summer-cup' when 9 then 'npl-theme-new-season'
   when 10 then 'npl-theme-halloween' when 11 then 'npl-theme-legends' when 12 then 'npl-theme-christmas' end as theme_key,
  m,
  case when m=7 then date '2030-07-22' else make_date(2030,m,case when m=1 then 3 else 1 end) end as start_date,
  case when m=6 then date '2030-06-08' when m=7 then date '2030-08-01'
   else (make_date(2030,m,1)+interval '1 month')::date end as end_date
 from months
),
rows as (
 select slug||'-2030' as edition_key,label||' Edition 2030'||case when m=6 then ' · Junio' when m=7 then ' · Julio' when m=8 then ' · Agosto' else '' end as title,
  theme_key,'Temática mensual '||label||' NEXUS 2030.' as description,
  start_date::timestamp at time zone 'America/Mexico_City' as starts_at,
  end_date::timestamp at time zone 'America/Mexico_City' as ends_at,
  'Sobre '||label||case when m=6 then ' Junio' when m=7 then ' Julio' when m=8 then ' Agosto' else '' end||' 2030' as pack_name,
  'nexus-'||slug||'-2030' as event_key,label||' 2030 · NEXUS' as event_title
 from schedule
),
editions as (
 insert into public.nexus_card_editions(edition_key,title,theme_key,description,visual_config,starts_at,ends_at,status)
 select edition_key,title,theme_key,description,'{}'::jsonb,starts_at,ends_at,'scheduled' from rows
 on conflict(edition_key) do update set title=excluded.title,theme_key=excluded.theme_key,description=excluded.description,
  starts_at=excluded.starts_at,ends_at=excluded.ends_at,status='scheduled'
 returning id,edition_key,title,theme_key,visual_config
),
cards as (
 insert into public.nexus_player_cards(profile_id,edition_id,card_code,edition_title_snapshot,theme_key_snapshot,visual_config_snapshot,
  card_type,rarity,overall,position,stats,source_type,is_active)
 select p.id,e.id,'BASE-'||upper(substr(replace(p.id::text,'-',''),1,12))||'-'||upper(substr(e.edition_key,1,30)),
  e.title,e.theme_key,e.visual_config,'base','normal',60,coalesce(nullif(p.primary_position,''),'MC'),'{}'::jsonb,'manual',true
 from public.profiles p cross join editions e on conflict do nothing returning id
),
packs as (
 insert into public.nexus_card_packs(edition_id,name,description,price_credits,cards_per_pack,rarity_weights,starts_at,ends_at,is_active)
 select e.id,r.pack_name,'Sobre temático de 1 carta · edición limitada NEXUS PRO LEAGUE.',100,1,'{"normal":100}'::jsonb,
  r.starts_at,r.ends_at,true
 from rows r join editions e using(edition_key)
 where not exists(select 1 from public.nexus_card_packs p where p.edition_id=e.id and p.name=r.pack_name)
 returning id
)
insert into public.nexus_theme_events(event_key,title,theme_key,starts_at,ends_at,priority,timezone,description,status)
select event_key,event_title,theme_key,starts_at,ends_at,50,'America/Mexico_City',description,'published' from rows
on conflict(event_key) do update set title=excluded.title,theme_key=excluded.theme_key,starts_at=excluded.starts_at,
 ends_at=excluded.ends_at,priority=50,timezone=excluded.timezone,description=excluded.description,status='published',updated_at=now();

insert into public.nexus_theme_events(event_key,title,theme_key,starts_at,ends_at,priority,timezone,description,status)
values('nexus-newyear-2030','Año Nuevo NEXUS 2030','npl-theme-newyear','2030-01-01 00:00:00-06','2030-01-03 00:00:00-06',110,'America/Mexico_City','Evento especial de Año Nuevo.','published')
on conflict(event_key) do update set title=excluded.title,theme_key=excluded.theme_key,starts_at=excluded.starts_at,
 ends_at=excluded.ends_at,priority=excluded.priority,timezone=excluded.timezone,description=excluded.description,status='published',updated_at=now();
