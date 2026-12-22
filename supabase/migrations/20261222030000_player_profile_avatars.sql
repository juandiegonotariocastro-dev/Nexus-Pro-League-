-- Player profile photos for NEXUS PRO LEAGUE
alter table public.profiles
  add column if not exists avatar_url text;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'player-avatars',
  'player-avatars',
  true,
  3145728,
  array['image/png','image/jpeg','image/webp']
)
on conflict (id) do nothing;

drop policy if exists nexus_player_avatars_public_read on storage.objects;
create policy nexus_player_avatars_public_read
on storage.objects for select
to anon, authenticated
using (bucket_id = 'player-avatars');

drop policy if exists nexus_player_avatars_owner_insert on storage.objects;
create policy nexus_player_avatars_owner_insert
on storage.objects for insert
to authenticated
with check (
  bucket_id = 'player-avatars'
  and (storage.foldername(name))[1] = (select auth.uid())::text
);

drop policy if exists nexus_player_avatars_owner_delete on storage.objects;
create policy nexus_player_avatars_owner_delete
on storage.objects for delete
to authenticated
using (
  bucket_id = 'player-avatars'
  and (storage.foldername(name))[1] = (select auth.uid())::text
);
