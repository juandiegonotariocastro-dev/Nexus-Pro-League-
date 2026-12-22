-- NEXUS seasonal/event theme calendar. Uses the same body theme classes as the page and card editions.
create table if not exists public.nexus_theme_events (
  id uuid primary key default gen_random_uuid(),
  event_key text not null unique check (event_key ~ '^[a-z0-9][a-z0-9_-]{2,79}$'),
  title text not null check (length(btrim(title)) between 3 and 120),
  theme_key text not null check (theme_key ~ '^npl-theme-[a-z0-9-]{2,60}$'),
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  priority smallint not null default 100 check (priority between 1 and 1000),
  timezone text not null default 'America/Mexico_City',
  source_url text check (source_url is null or source_url ~ '^https://'),
  description text,
  status text not null default 'scheduled' check (status in ('draft','scheduled','published','cancelled')),
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (ends_at>starts_at)
);
create index if not exists nexus_theme_events_active_idx on public.nexus_theme_events(status,priority desc,starts_at,ends_at);
alter table public.nexus_theme_events enable row level security;
drop policy if exists nexus_theme_events_public_read on public.nexus_theme_events;
create policy nexus_theme_events_anon_read on public.nexus_theme_events for select to anon using (status='published' and ends_at>now());
create policy nexus_theme_events_auth_read on public.nexus_theme_events for select to authenticated using ((status='published' and ends_at>now()) or private.is_nexus_admin());
drop policy if exists nexus_theme_events_admin_write on public.nexus_theme_events;
create policy nexus_theme_events_admin_insert on public.nexus_theme_events for insert to authenticated with check (private.is_nexus_admin());
create policy nexus_theme_events_admin_update on public.nexus_theme_events for update to authenticated using (private.is_nexus_admin()) with check (private.is_nexus_admin());
create policy nexus_theme_events_admin_delete on public.nexus_theme_events for delete to authenticated using (private.is_nexus_admin());
grant select on public.nexus_theme_events to anon,authenticated;