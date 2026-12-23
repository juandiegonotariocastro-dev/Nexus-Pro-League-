-- Discord account links for NEXUS PRO LEAGUE.
-- OAuth access tokens are deliberately not persisted; the bot token belongs in Worker secrets.
create table if not exists public.social_connections (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.profiles(id) on delete cascade,
  provider text not null check (provider in ('discord')),
  external_user_id text not null,
  username text not null,
  avatar_url text,
  connected_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (provider, profile_id),
  unique (provider, external_user_id)
);
create index if not exists social_connections_profile_provider_idx
  on public.social_connections(profile_id, provider);
alter table public.social_connections enable row level security;
revoke all on public.social_connections from anon, authenticated;
grant select, delete on public.social_connections to authenticated;
create policy "Players can view their own social connections"
  on public.social_connections for select to authenticated
  using ((select auth.uid()) = profile_id);
create policy "Players can disconnect their own social connections"
  on public.social_connections for delete to authenticated
  using ((select auth.uid()) = profile_id);
-- Inserts and updates are performed only by the trusted Worker using the service-role key.
