-- Allow platform-wide editorial content before competitions are created.
alter table public.competition_media alter column competition_id drop not null;

-- Seed the already-approved seasonal schedule so the thematic calendar is not empty.
insert into public.nexus_theme_events
  (event_key,title,theme_key,starts_at,ends_at,priority,timezone,description,status)
values
  ('nexus-christmas-2026','Temporada navideña NEXUS 2026','npl-theme-christmas',
   '2026-12-01 00:00:00-06','2027-01-01 00:00:00-06',100,'America/Mexico_City',
   'Edición navideña de NEXUS PRO LEAGUE. La identidad visual aprobada se mantiene durante esta temporada.','published'),
  ('nexus-newyear-2027','Año nuevo NEXUS 2027','npl-theme-newyear',
   '2027-01-01 00:00:00-06','2027-01-03 00:00:00-06',110,'America/Mexico_City',
   'Transición visual de Año Nuevo; al finalizar, vuelve la temática estacional vigente.','published')
on conflict (event_key) do nothing;
