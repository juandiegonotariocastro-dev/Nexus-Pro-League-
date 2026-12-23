-- NEXUS match evidence and administrator-only Relampago results.
-- Applied to Supabase project phokjrbkdtmkpwqxrjte on 2026-12-23.

alter table public.match_team_reports
  add column if not exists evidence_files jsonb not null default '[]'::jsonb;

insert into storage.buckets (id,name,public,file_size_limit,allowed_mime_types)
values ('match-evidence','match-evidence',true,15728640,array['image/jpeg','image/png','image/webp','application/pdf'])
on conflict (id) do update set public=true,file_size_limit=15728640,allowed_mime_types=excluded.allowed_mime_types;

drop policy if exists "Match evidence upload by owner" on storage.objects;
create policy "Match evidence upload by owner" on storage.objects for insert to authenticated
with check (bucket_id='match-evidence' and split_part(name,'/',1)=(select auth.uid())::text);
drop policy if exists "Match evidence public read" on storage.objects;
create policy "Match evidence public read" on storage.objects for select to anon,authenticated
using (bucket_id='match-evidence');

create or replace function private.nexus_attach_match_evidence(p_match_id uuid,p_files jsonb)
returns integer language plpgsql security definer
set search_path=pg_catalog,public,private,pg_temp as $$
declare v_uid uuid:=auth.uid(); v_team uuid; v_count integer;
begin
 if v_uid is null then raise exception 'Debes iniciar sesión.'; end if;
 if jsonb_typeof(coalesce(p_files,'[]'::jsonb))<>'array' then raise exception 'Los archivos deben ser una lista.'; end if;
 if jsonb_array_length(coalesce(p_files,'[]'::jsonb))>8 then raise exception 'Puedes adjuntar hasta 8 evidencias.'; end if;
 select tm.team_id into v_team from public.team_members tm
 where tm.profile_id=v_uid and tm.membership_role in ('head_coach','co_coach')
 and tm.team_id in (select x.team_id from public.match_team_reports x where x.match_id=p_match_id and x.reported_by=v_uid) limit 1;
 if v_team is null then raise exception 'Solo puedes adjuntar evidencias a tu propio reporte.'; end if;
 if exists(select 1 from jsonb_array_elements(coalesce(p_files,'[]'::jsonb)) f where coalesce(f->>'path','') not like v_uid::text||'/%') then raise exception 'Ruta de evidencia no válida.'; end if;
 update public.match_team_reports set evidence_files=coalesce(p_files,'[]'::jsonb),updated_at=now()
 where match_id=p_match_id and team_id=v_team and reported_by=v_uid;
 get diagnostics v_count=row_count;
 if v_count=0 then raise exception 'No se encontró tu reporte.'; end if;
 return v_count;
end $$;

create or replace function public.nexus_attach_match_evidence(p_match_id uuid,p_files jsonb)
returns integer language sql set search_path=pg_catalog,public,private
as $$ select private.nexus_attach_match_evidence(p_match_id,p_files); $$;
revoke all on function public.nexus_attach_match_evidence(uuid,jsonb) from public,anon;
grant execute on function public.nexus_attach_match_evidence(uuid,jsonb) to authenticated;

create or replace function private.nexus_block_relampago_dt_reports()
returns trigger language plpgsql set search_path=pg_catalog,public as $$
begin
 if exists(select 1 from public.matches m join public.competitions c on c.id=m.competition_id
 where m.id=new.match_id and c.competition_type in ('night_session','midnight_session')) then
 raise exception 'En Relámpagos, únicamente administración registra los resultados. No se aceptan reportes de DTs.';
 end if;
 return new;
end $$;
drop trigger if exists nexus_block_relampago_dt_reports on public.match_team_reports;
create trigger nexus_block_relampago_dt_reports before insert or update on public.match_team_reports
for each row execute function private.nexus_block_relampago_dt_reports();

create or replace function private.nexus_validate_match_lineup_eleven()
returns trigger language plpgsql set search_path=pg_catalog,public as $$
declare v_starters integer;
begin
 if jsonb_typeof(coalesce(new.slots,'[]'::jsonb))<>'array' then raise exception 'La alineación debe ser una lista.'; end if;
 select count(*) into v_starters from jsonb_to_recordset(new.slots) as x(player_id uuid,slot_type text) where x.slot_type='starter';
 if v_starters<>11 then raise exception 'La alineación debe contener exactamente 11 titulares.'; end if;
 return new;
end $$;
drop trigger if exists nexus_validate_match_lineup_eleven on public.match_team_lineups;
create trigger nexus_validate_match_lineup_eleven before insert or update of slots on public.match_team_lineups
for each row execute function private.nexus_validate_match_lineup_eleven();

create or replace function public.nexus_admin_set_relampago_result(p_match_id uuid,p_home_goals integer,p_away_goals integer)
returns jsonb language plpgsql security definer
set search_path=pg_catalog,public,private,pg_temp as $$
declare v_match public.matches%rowtype; v_comp public.competitions%rowtype; v_winner uuid; v_advance jsonb;
begin
 if not private.is_nexus_admin() then raise exception 'Solo administración puede registrar resultados de Relámpagos.'; end if;
 if p_home_goals is null or p_away_goals is null or p_home_goals not between 0 and 99 or p_away_goals not between 0 and 99 then raise exception 'El marcador debe estar entre 0 y 99.'; end if;
 select * into v_match from public.matches where id=p_match_id for update;
 if not found then raise exception 'Partido no encontrado.'; end if;
 select * into v_comp from public.competitions where id=v_match.competition_id for update;
 if not found or v_comp.competition_type not in ('night_session','midnight_session') then raise exception 'El partido no pertenece a un Relámpago.'; end if;
 if v_comp.status not in ('active','finished') then raise exception 'El Relámpago todavía no está en curso.'; end if;
 v_winner:=case when p_home_goals>p_away_goals then v_match.home_team_id when p_away_goals>p_home_goals then v_match.away_team_id else null end;
 update public.matches set home_goals=p_home_goals,away_goals=p_away_goals,status='finished',winner_team_id=v_winner where id=p_match_id;
 update public.competition_rounds set status='finished' where id=v_match.competition_round_id
 and not exists(select 1 from public.matches x where x.competition_round_id=v_match.competition_round_id and x.id<>p_match_id and x.status<>'finished');
 if v_match.playoff_match_id is not null then perform private.nexus_complete_playoff_match(v_match.playoff_match_id,p_home_goals,p_away_goals); end if;
 update public.league_fixtures set status='finished' where match_id=p_match_id;
 v_advance:=public.nexus_advance_relampago(v_comp.id);
 return jsonb_build_object('status','finished','match_id',p_match_id,'winner_team_id',v_winner,'advance',v_advance);
end $$;
revoke all on function public.nexus_admin_set_relampago_result(uuid,integer,integer) from public,anon;
grant execute on function public.nexus_admin_set_relampago_result(uuid,integer,integer) to authenticated;

-- Keep the public RPC as SECURITY INVOKER; authorization and writes live in private.
create or replace function private.nexus_admin_set_relampago_result(
 p_match_id uuid,p_home_goals integer,p_away_goals integer
) returns jsonb
language plpgsql security definer
set search_path=pg_catalog,public,private,pg_temp
as $$
declare v_match public.matches%rowtype; v_comp public.competitions%rowtype; v_winner uuid; v_advance jsonb;
begin
 if not private.is_nexus_admin() then raise exception 'Solo administración puede registrar resultados de Relámpagos.'; end if;
 if p_home_goals is null or p_away_goals is null or p_home_goals not between 0 and 99 or p_away_goals not between 0 and 99 then raise exception 'El marcador debe estar entre 0 y 99.'; end if;
 select * into v_match from public.matches where id=p_match_id for update;
 if not found then raise exception 'Partido no encontrado.'; end if;
 select * into v_comp from public.competitions where id=v_match.competition_id for update;
 if not found or v_comp.competition_type not in ('night_session','midnight_session') then raise exception 'El partido no pertenece a un Relámpago.'; end if;
 if v_comp.status not in ('active','finished') then raise exception 'El Relámpago todavía no está en curso.'; end if;
 v_winner:=case when p_home_goals>p_away_goals then v_match.home_team_id when p_away_goals>p_home_goals then v_match.away_team_id else null end;
 update public.matches set home_goals=p_home_goals,away_goals=p_away_goals,status='finished',winner_team_id=v_winner where id=p_match_id;
 update public.competition_rounds set status='finished' where id=v_match.competition_round_id
 and not exists(select 1 from public.matches x where x.competition_round_id=v_match.competition_round_id and x.id<>p_match_id and x.status<>'finished');
 if v_match.playoff_match_id is not null then perform private.nexus_complete_playoff_match(v_match.playoff_match_id,p_home_goals,p_away_goals); end if;
 update public.league_fixtures set status='finished' where match_id=p_match_id;
 v_advance:=public.nexus_advance_relampago(v_comp.id);
 return jsonb_build_object('status','finished','match_id',p_match_id,'winner_team_id',v_winner,'advance',v_advance);
end $$;
revoke all on function private.nexus_admin_set_relampago_result(uuid,integer,integer) from public,anon;
grant execute on function private.nexus_admin_set_relampago_result(uuid,integer,integer) to authenticated;
create or replace function public.nexus_admin_set_relampago_result(p_match_id uuid,p_home_goals integer,p_away_goals integer)
returns jsonb language sql set search_path=pg_catalog,public,private
as $$ select private.nexus_admin_set_relampago_result(p_match_id,p_home_goals,p_away_goals); $$;
revoke all on function public.nexus_admin_set_relampago_result(uuid,integer,integer) from public,anon;
grant execute on function public.nexus_admin_set_relampago_result(uuid,integer,integer) to authenticated;
