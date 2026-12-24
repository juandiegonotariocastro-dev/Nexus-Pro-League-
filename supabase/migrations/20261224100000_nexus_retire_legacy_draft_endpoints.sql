-- NEXUS no ofrece el sistema Draft. Se retiran sus endpoints y permisos
-- sin borrar tablas ni registros históricos, para conservar trazabilidad.
begin;

drop policy if exists nexus_draft_registration_read_own on public.draft_registrations;
drop policy if exists nexus_draft_registration_insert_own on public.draft_registrations;

revoke all on table public.draft_registrations from public, anon, authenticated;
revoke all on table public.draft_picks from public, anon, authenticated;
revoke all on table public.draft_team_order from public, anon, authenticated;

alter table public.draft_registrations enable row level security;
alter table public.draft_picks enable row level security;
alter table public.draft_team_order enable row level security;

drop function if exists public.nexus_generate_draft_order(uuid);
drop function if exists public.nexus_record_draft_pick(uuid, uuid, uuid, integer);
drop function if exists public.nexus_undo_draft_pick(uuid);

commit;
