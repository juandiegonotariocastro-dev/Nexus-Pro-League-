-- NEXUS PRO LEAGUE
-- Security hardening: private match evidence and trusted official statistics.
-- Applied to Supabase project phokjrbkdtmkpwqxrjte.

begin;

update storage.buckets
set public = false,
    file_size_limit = 15728640,
    allowed_mime_types = array['image/jpeg','image/png','image/webp','application/pdf']
where id = 'match-evidence';

drop policy if exists "Match evidence public read" on storage.objects;
create policy "Match evidence read by match participants"
on storage.objects
for select
to authenticated
using (
  bucket_id = 'match-evidence'
  and (
    private.is_nexus_admin()
    or exists (
      select 1
      from public.match_team_reports r
      join public.matches m on m.id = r.match_id
      where r.reported_by::text = (storage.foldername(storage.objects.name))[1]
        and (
          private.is_team_coach(m.home_team_id)
          or private.is_team_coach(m.away_team_id)
        )
    )
  )
);

drop policy if exists match_team_reports_public_read on public.match_team_reports;
create policy match_team_reports_participant_read
on public.match_team_reports
for select
to authenticated
using (
  private.is_nexus_admin()
  or exists (
    select 1
    from public.matches m
    where m.id = match_team_reports.match_id
      and (
        private.is_team_coach(m.home_team_id)
        or private.is_team_coach(m.away_team_id)
      )
  )
);

drop policy if exists player_match_stats_coach_insert on public.player_match_stats;
drop policy if exists player_match_stats_coach_update on public.player_match_stats;

create policy player_match_stats_admin_insert
on public.player_match_stats
for insert
to authenticated
with check (private.is_nexus_admin());

create policy player_match_stats_admin_update
on public.player_match_stats
for update
to authenticated
using (private.is_nexus_admin())
with check (private.is_nexus_admin());

commit;
