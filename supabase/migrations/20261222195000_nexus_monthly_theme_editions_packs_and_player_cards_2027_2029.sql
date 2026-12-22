-- Monthly themed editions and packs through 2029.
-- The men's World Cup theme is intentionally not scheduled in 2027-2029.
with years as (select generate_series(2027,2029) as y),
months as (select generate_series(1,12) as m),
schedule as (
 select
  case
   when m=6 then 'summer-cup-june'
   when m=7 then 'summer-cup-july'
   when m=8 and y=2027 then 'summer-cup'
   when m=8 then 'summer-cup-august'
   else case m when 1 then 'winter' when 2 then 'valentines' when 3 then 'spring'
    when 4 then 'champions-road' when 5 then 'champions-final' when 9 then 'new-season'
    when 10 then 'halloween' when 11 then 'legends' when 12 then 'christmas' end
  end as slug,
  case m when 1 then 'Winter' when 2 then 'Valentine' when 3 then 'Spring'
   when 4 then 'Road to Champions' when 5 then 'Champions Final' when 6 then 'Summer Cup'
   when 7 then 'Summer Cup' when 8 then 'Summer Cup' when 9 then 'New Season'
   when 10 then 'Halloween' when 11 then 'Legends' when 12 then 'Christmas' end as label,
  case m when 1 then 'npl-theme-winter' when 2 then 'npl-theme-valentines' when 3 then 'npl-theme-spring'
   when 4 then 'npl-theme-champions-road' when 5 then 'npl-theme-champions-final'
   when 6 then 'npl-theme-summer-cup' when 7 then 'npl-theme-summer-cup' when 8 then 'npl-theme-summer-cup'
   when 9 then 'npl-theme-new-season' when 10 then 'npl-theme-halloween' when 11 then 'npl-theme-legends'
   when 12 then 'npl-theme-christmas' end as theme_key,
  y,m,
  case when y=2027 and m=7 then make_date(y,m,26) else make_date(y,m,case when m=1 then 3 else 1 end) end as start_date,
  case when y=2027 and m=6 then make_date(y,m,24)
       when y=2027 and m=7 then make_date(2027,8,1)
       else (make_date(y,m,1)+interval '1 month')::date end as end_date
 from years cross join months
),
rows as (
 select slug||'-'||y as edition_key,
  label||' Edition '||y||case when m=6 then ' · Junio' when m=7 then ' · Julio' when m=8 then ' · Agosto' else '' end as title,
  theme_key,'Temática mensual '||label||' NEXUS '||y||'.' as description,
  start_date::timestamp at time zone 'America/Mexico_City' as starts_at,
  end_date::timestamp at time zone 'America/Mexico_City' as ends_at,
  'Sobre '||label||case when m=6 then ' Junio' when m=7 then ' Julio' when m=8 then ' Agosto' else '' end||' '||y as pack_name,
  'nexus-'||slug||'-'||y as event_key,
  label||' '||y||' · NEXUS' as event_title
 from schedule
),
editions as (
 insert into public.nexus_card_editions(edition_key,title,theme_key,description,visual_config,starts_at,ends_at,status)
 select edition_key,title,theme_key,description,'{}'::jsonb,starts_at,ends_at,'scheduled' from rows
 on conflict(edition_key) do update set title=excluded.title,theme_key=excluded.theme_key,description=excluded.description,
  starts_at=excluded.starts_at,ends_at=excluded.ends_at,status='scheduled'
 returning id,edition_key,title,theme_key,visual_config
),
base_cards as (
 insert into public.nexus_player_cards(profile_id,edition_id,card_code,edition_title_snapshot,theme_key_snapshot,visual_config_snapshot,
  card_type,rarity,overall,position,stats,source_type,is_active)
 select p.id,e.id,'BASE-'||upper(substr(replace(p.id::text,'-',''),1,12))||'-'||upper(substr(e.edition_key,1,30)),
  e.title,e.theme_key,e.visual_config,'base','normal',60,coalesce(nullif(p.primary_position,''),'MC'),'{}'::jsonb,'manual',true
 from public.profiles p cross join editions e
 on conflict do nothing returning id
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

insert into public.nexus_theme_events(event_key,title,theme_key,starts_at,ends_at,priority,timezone,source_url,description,status)
values
 ('nexus-newyear-2027','Año nuevo NEXUS 2027','npl-theme-newyear','2027-01-01 00:00:00-06','2027-01-03 00:00:00-06',110,'America/Mexico_City',null,'Evento especial de Año Nuevo.','published'),
 ('nexus-womens-world-cup-brazil-2027','Mundial Femenil Brasil 2027 · NEXUS PRO LEAGUE','npl-theme-womens-world-cup',
  '2027-06-24 00:00:00-06','2027-07-26 00:00:00-06',150,'America/Mexico_City',
  'https://www.fifa.com/en/tournaments/womens/womensworldcup/brazil-2027/',
  'Evento especial inspirado en la Copa Mundial Femenina de la FIFA Brasil 2027.','published'),
 ('nexus-newyear-2028','Año Nuevo NEXUS 2028','npl-theme-newyear','2028-01-01 00:00:00-06','2028-01-03 00:00:00-06',110,'America/Mexico_City',null,'Evento especial de Año Nuevo.','published'),
 ('nexus-newyear-2029','Año Nuevo NEXUS 2029','npl-theme-newyear','2029-01-01 00:00:00-06','2029-01-03 00:00:00-06',110,'America/Mexico_City',null,'Evento especial de Año Nuevo.','published')
on conflict(event_key) do update set title=excluded.title,theme_key=excluded.theme_key,starts_at=excluded.starts_at,
 ends_at=excluded.ends_at,priority=excluded.priority,timezone=excluded.timezone,source_url=excluded.source_url,
 description=excluded.description,status='published',updated_at=now();

create or replace function public.nexus_seed_player_cards_for_future_editions()
returns trigger language plpgsql security definer set search_path=public,private,pg_temp as $$
begin
 insert into public.nexus_player_cards(profile_id,edition_id,card_code,edition_title_snapshot,theme_key_snapshot,visual_config_snapshot,
  card_type,rarity,overall,position,stats,source_type,is_active)
 select new.id,e.id,'BASE-'||upper(substr(replace(new.id::text,'-',''),1,12))||'-'||upper(substr(e.edition_key,1,30)),
  e.title,e.theme_key,e.visual_config,'base','normal',60,coalesce(nullif(new.primary_position,''),'MC'),'{}'::jsonb,'manual',true
 from public.nexus_card_editions e where e.status in ('active','scheduled')
 on conflict do nothing;
 return new;
end;
$$;
drop trigger if exists nexus_profiles_seed_future_cards on public.profiles;
create trigger nexus_profiles_seed_future_cards after insert on public.profiles
for each row execute function public.nexus_seed_player_cards_for_future_editions();

create or replace function public.nexus_generate_base_cards(p_edition_id uuid)
returns integer language plpgsql security definer set search_path=public,private,pg_temp as $$
declare v_edition public.nexus_card_editions%rowtype; v_count integer;
begin
 if not private.is_nexus_admin() then raise exception 'Solo administración puede generar cartas base.'; end if;
 select * into v_edition from public.nexus_card_editions where id=p_edition_id and status='active';
 if not found then raise exception 'La edición debe estar activa.'; end if;
 insert into public.nexus_player_cards(profile_id,edition_id,card_code,edition_title_snapshot,theme_key_snapshot,visual_config_snapshot,
  card_type,rarity,overall,position,stats,source_type,is_active)
 select p.id,p_edition_id,'BASE-'||upper(substr(replace(p.id::text,'-',''),1,12))||'-'||upper(substr(v_edition.edition_key,1,30)),
  v_edition.title,v_edition.theme_key,v_edition.visual_config,'base','normal',60,coalesce(nullif(p.primary_position,''),'MC'),'{}'::jsonb,'manual',true
 from public.profiles p
 where not exists(select 1 from public.nexus_player_cards c where c.profile_id=p.id and c.edition_id=p_edition_id and c.card_type='base')
 on conflict do nothing;
 get diagnostics v_count=row_count;
 return v_count;
end;
$$;
