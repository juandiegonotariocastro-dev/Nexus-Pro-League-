alter table public.teams
  add column if not exists created_by uuid references public.profiles(id) on delete set null,
  add column if not exists approval_status text not null default 'approved';

alter table public.teams
  drop constraint if exists teams_approval_status_check;
alter table public.teams
  add constraint teams_approval_status_check
  check (approval_status in ('pending','approved','rejected','suspended'));

create index if not exists teams_created_by_idx on public.teams(created_by);
create index if not exists teams_approval_status_idx on public.teams(approval_status);

drop policy if exists teams_player_create on public.teams;
create policy teams_player_create
on public.teams
for insert
to authenticated
with check (
  created_by = (select auth.uid())
  and approval_status = 'pending'
);

drop policy if exists teams_creator_update_pending on public.teams;
create policy teams_creator_update_pending
on public.teams
for update
to authenticated
using (created_by = (select auth.uid()) and approval_status = 'pending')
with check (created_by = (select auth.uid()) and approval_status = 'pending');

drop policy if exists team_members_creator_head_coach_insert on public.team_members;
create policy team_members_creator_head_coach_insert
on public.team_members
for insert
to authenticated
with check (
  profile_id = (select auth.uid())
  and membership_role = 'head_coach'
  and exists (
    select 1 from public.teams t
    where t.id = team_id
      and t.created_by = (select auth.uid())
  )
);

create or replace function public.nexus_create_team(
  p_name text,
  p_ea_club_id text default null,
  p_badge_url text default null,
  p_ea_platform text default 'common-gen5'
)
returns uuid
language plpgsql
security invoker
set search_path = pg_catalog, public
as $$
declare
  v_user uuid := auth.uid();
  v_team_id uuid;
  v_name text := btrim(coalesce(p_name, ''));
begin
  if v_user is null then
    raise exception 'Debes iniciar sesión para crear un equipo.';
  end if;
  if v_name = '' then
    raise exception 'El nombre del equipo es obligatorio.';
  end if;
  if length(v_name) > 60 then
    raise exception 'El nombre del equipo no puede superar 60 caracteres.';
  end if;
  if exists (
    select 1 from public.team_members tm
    where tm.profile_id = v_user
      and tm.membership_role in ('head_coach','co_coach')
  ) then
    raise exception 'Ya eres DT de un equipo. No puedes crear otro mientras conserves ese cargo.';
  end if;

  insert into public.teams(name, ea_club_id, badge_url, ea_platform, created_by, approval_status)
  values (v_name, nullif(btrim(p_ea_club_id), ''), nullif(btrim(p_badge_url), ''),
          coalesce(nullif(btrim(p_ea_platform), ''), 'common-gen5'), v_user, 'pending')
  returning id into v_team_id;

  insert into public.team_members(team_id, profile_id, membership_role)
  values (v_team_id, v_user, 'head_coach');

  return v_team_id;
end;
$$;

revoke all on function public.nexus_create_team(text,text,text,text) from public;
revoke all on function public.nexus_create_team(text,text,text,text) from anon;
grant execute on function public.nexus_create_team(text,text,text,text) to authenticated;

grant select on public.teams to anon, authenticated;
grant insert, update on public.teams to authenticated;
grant select, insert on public.team_members to authenticated;
