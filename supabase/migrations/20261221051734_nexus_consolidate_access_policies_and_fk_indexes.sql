-- Consolidate equivalent permissive policies and add indexes for uncovered foreign keys.

-- Remove overlapping permissive policies without changing effective access.
drop policy if exists competition_qualifiers_admin_write on public.competition_qualifiers;
create policy competition_qualifiers_admin_insert on public.competition_qualifiers
for insert to authenticated with check (private.is_nexus_admin());
create policy competition_qualifiers_admin_update on public.competition_qualifiers
for update to authenticated using (private.is_nexus_admin()) with check (private.is_nexus_admin());
create policy competition_qualifiers_admin_delete on public.competition_qualifiers
for delete to authenticated using (private.is_nexus_admin());

drop policy if exists team_members_admin_insert on public.team_members;
drop policy if exists team_members_creator_head_coach_insert on public.team_members;
create policy team_members_insert_access on public.team_members
for insert to authenticated with check (
  private.is_nexus_admin()
  or (
    profile_id = (select auth.uid())
    and membership_role = 'head_coach'
    and exists (
      select 1 from public.teams t
      where t.id = team_members.team_id
        and t.created_by = (select auth.uid())
    )
  )
);

drop policy if exists nexus_admin_insert on public.teams;
drop policy if exists teams_player_create on public.teams;
create policy teams_insert_access on public.teams
for insert to authenticated with check (
  private.is_nexus_admin()
  or (
    created_by = (select auth.uid())
    and approval_status = 'pending'
  )
);

drop policy if exists nexus_admin_update on public.teams;
drop policy if exists teams_creator_update_pending on public.teams;
create policy teams_update_access on public.teams
for update to authenticated
using (
  private.is_nexus_admin()
  or (
    created_by = (select auth.uid())
    and approval_status = 'pending'
  )
)
with check (
  private.is_nexus_admin()
  or (
    created_by = (select auth.uid())
    and approval_status = 'pending'
  )
);

-- Cover foreign keys identified by Supabase performance advisors.
create index if not exists competition_qualifiers_team_id_idx on public.competition_qualifiers(team_id);
create index if not exists competitions_champion_team_id_idx on public.competitions(champion_team_id);
create index if not exists matches_winner_team_id_idx on public.matches(winner_team_id);
