drop policy if exists team_members_read_self_and_team on public.team_members;
create policy team_members_read_self_and_team
on public.team_members
for select to authenticated
using (profile_id=(select auth.uid()) or private.is_team_coach(team_id));

drop policy if exists profiles_read_team_roster on public.profiles;
create policy profiles_read_team_roster
on public.profiles
for select to authenticated
using (
  id=(select auth.uid())
  or exists (
    select 1 from public.team_members tm
    where tm.profile_id=profiles.id
      and private.is_team_coach(tm.team_id)
  )
);
