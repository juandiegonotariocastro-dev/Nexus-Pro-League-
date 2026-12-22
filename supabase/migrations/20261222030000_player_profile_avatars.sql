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

-- Expose avatar URLs in the public player directory without exposing private profile fields.
drop view if exists public.public_player_directory;
drop function if exists private.public_player_directory_data();
create function private.public_player_directory_data()
returns table(id uuid,gamertag text,primary_position text,secondary_position text,jersey_number integer,team_id uuid,team_name text,team_badge_url text,membership_role text,avatar_url text)
language sql stable security definer set search_path=pg_catalog,public
as $function$
 select p.id,p.gamertag,p.primary_position,p.secondary_position,p.jersey_number,tm.team_id,t.name as team_name,t.badge_url as team_badge_url,tm.membership_role,p.avatar_url
 from public.profiles p
 left join lateral (
  select m.team_id,m.membership_role from public.team_members m where m.profile_id=p.id
  order by case m.membership_role when 'head_coach' then 1 when 'co_coach' then 2 else 3 end,m.created_at desc limit 1
 ) tm on true
 left join public.teams t on t.id=tm.team_id and t.approval_status='approved'
 where p.role='player';
$function$;
create view public.public_player_directory with (security_invoker=true) as select * from private.public_player_directory_data();
grant select on public.public_player_directory to anon,authenticated;
grant execute on function private.public_player_directory_data() to anon,authenticated;

-- Restrict profile photo changes to the authenticated player's own profile.
create or replace function public.set_player_avatar_url(p_avatar_url text)
returns text language plpgsql security definer set search_path=pg_catalog,public
as $$
declare v_id uuid := auth.uid(); v_url text;
begin
 if v_id is null then raise exception 'Debes iniciar sesión.'; end if;
 if p_avatar_url is null or p_avatar_url !~ '^https://[a-z0-9-]+\\.supabase\\.co/storage/v1/object/public/player-avatars/' then
   raise exception 'La URL de la foto no es válida.';
 end if;
 update public.profiles set avatar_url=p_avatar_url where id=v_id and role='player' returning avatar_url into v_url;
 if v_url is null then raise exception 'No se encontró el perfil de jugador.'; end if;
 return v_url;
end;
$$;
revoke all on function public.set_player_avatar_url(text) from public,anon;
grant execute on function public.set_player_avatar_url(text) to authenticated;
