drop policy if exists "team_badges_owner_upload" on storage.objects;
create policy "team_badges_owner_upload"
on storage.objects
for insert
to authenticated
with check (
  bucket_id = 'team-badges'
  and (storage.foldername(name))[1] = (select auth.uid())::text
);

drop policy if exists "team_badges_owner_delete" on storage.objects;
create policy "team_badges_owner_delete"
on storage.objects
for delete
to authenticated
using (
  bucket_id = 'team-badges'
  and (storage.foldername(name))[1] = (select auth.uid())::text
);
