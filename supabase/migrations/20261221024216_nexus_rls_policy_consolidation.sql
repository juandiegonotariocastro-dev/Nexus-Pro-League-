drop policy if exists profiles_read_team_roster on public.profiles;
drop policy if exists profiles_select_access on public.profiles;
create policy profiles_select_access
on public.profiles
for select to authenticated
using (
  id=(select auth.uid())
  or private.is_nexus_admin()
  or exists (
    select 1 from public.team_members tm
    where tm.profile_id=profiles.id
      and private.is_team_coach(tm.team_id)
  )
);

drop policy if exists nexus_admin_all on public.team_members;
drop policy if exists team_members_read_self_and_team on public.team_members;
create policy team_members_select_access
on public.team_members
for select to authenticated
using (
  profile_id=(select auth.uid())
  or private.is_nexus_admin()
  or private.is_team_coach(team_id)
);
create policy team_members_admin_insert
on public.team_members
for insert to authenticated
with check (private.is_nexus_admin());
create policy team_members_admin_update
on public.team_members
for update to authenticated
using (private.is_nexus_admin())
with check (private.is_nexus_admin());
create policy team_members_admin_delete
on public.team_members
for delete to authenticated
using (private.is_nexus_admin());
