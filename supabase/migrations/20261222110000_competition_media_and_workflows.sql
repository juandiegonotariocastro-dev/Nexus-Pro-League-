-- Verified competition operations extensions: media, loan approval and existing suspension integration.
-- Feature branch only. Not applied to the production Supabase project.

create table if not exists public.competition_media (
  id uuid primary key default gen_random_uuid(),
  competition_id uuid not null references public.competitions(id) on delete cascade,
  created_by uuid not null references public.profiles(id),
  media_type text not null check (media_type in ('live_stream','article','highlight','press_release')),
  provider text not null default 'other' check (provider in ('twitch','youtube','kick','website','other')),
  title text not null check (length(trim(title)) between 3 and 160),
  description text,
  url text not null check (url ~ '^https://'),
  scheduled_at timestamptz,
  published boolean not null default false,
  created_at timestamptz not null default now(),
  check (description is null or length(description) <= 3000)
);
create index if not exists competition_media_feed_idx
  on public.competition_media(competition_id,published,scheduled_at desc,created_at desc);

alter table public.competition_media enable row level security;
grant select on public.competition_media to anon,authenticated;
grant insert,update,delete on public.competition_media to authenticated;

drop policy if exists competition_media_public_read on public.competition_media;
create policy competition_media_public_read on public.competition_media
  for select to anon,authenticated using (published or (select private.is_nexus_admin()));
drop policy if exists competition_media_admin_write on public.competition_media;
create policy competition_media_admin_write on public.competition_media
  for all to authenticated using ((select private.is_nexus_admin()))
  with check ((select private.is_nexus_admin()));

-- A temporary loan is only finalized after the receiving club's DT approves it.
-- Direct table updates are disabled; the SECURITY DEFINER RPC validates the destination club.
revoke update on public.player_loans from authenticated;
create or replace function public.nexus_review_player_loan(p_loan_id uuid,p_approve boolean)
returns text
language plpgsql
security definer
set search_path = public, private, pg_temp
as $$
declare
  v_loan public.player_loans%rowtype;
begin
  if auth.uid() is null then raise exception 'Debes iniciar sesión.'; end if;
  select * into v_loan from public.player_loans where id=p_loan_id for update;
  if not found then raise exception 'La solicitud de cesión no existe.'; end if;
  if not private.is_nexus_admin() and not private.is_team_coach(v_loan.to_team_id) then
    raise exception 'Solo administración o el DT del club receptor puede resolver esta cesión.';
  end if;
  if v_loan.status <> 'pending' then raise exception 'La solicitud ya fue resuelta.'; end if;
  update public.player_loans
  set status=case when p_approve then 'approved' else 'rejected' end,
      reviewed_by=auth.uid(),reviewed_at=now()
  where id=p_loan_id;
  return case when p_approve then 'Cesión aprobada.' else 'Cesión rechazada.' end;
end;
$$;
revoke all on function public.nexus_review_player_loan(uuid,boolean) from public,anon;
grant execute on function public.nexus_review_player_loan(uuid,boolean) to authenticated;

-- Keep profiles.red_card_ban as the live suspension source of truth.
-- disciplinary_cases is the auditable case history, not a second active-ban counter.
create or replace function private.nexus_sync_disciplinary_suspension()
returns trigger
language plpgsql
security definer
set search_path = public, private, pg_temp
as $$
begin
  if new.status='decided' and new.ban_matches>0 then
    update public.profiles
    set red_card_ban=new.ban_matches,
        red_card_reason=coalesce(new.decision,'Sanción disciplinaria'),
        red_card_date=coalesce(new.decided_at,now()),
        red_card_source='nexus_disciplinary_case:'||new.id::text,
        red_card_match_id=new.match_id::text
    where id=new.profile_id;
  elsif old.status='decided' and old.ban_matches>0
     and (new.status<>'decided' or new.ban_matches=0) then
    update public.profiles
    set red_card_ban=0,red_card_reason=null,red_card_date=null,
        red_card_source=null,red_card_match_id=null
    where id=new.profile_id
      and red_card_source='nexus_disciplinary_case:'||new.id::text;
  end if;
  return new;
end;
$$;
revoke all on function private.nexus_sync_disciplinary_suspension() from public,anon,authenticated;
drop trigger if exists nexus_sync_disciplinary_suspension on public.disciplinary_cases;
create trigger nexus_sync_disciplinary_suspension
  after insert or update of status,ban_matches,decision,decided_at
  on public.disciplinary_cases
  for each row execute function private.nexus_sync_disciplinary_suspension();

-- An accepted appeal revokes the active sanction in the existing profiles suspension fields.
create or replace function private.nexus_notify_appeal_resolution()
returns trigger
language plpgsql
security definer
set search_path = public, private, pg_temp
as $$
begin
  if new.status is distinct from old.status and new.status in ('accepted','rejected') then
    if new.status='accepted' then
      update public.disciplinary_cases
      set status='dismissed',
          decision=concat_ws(E'\n',nullif(decision,''),'Sanción revocada por apelación aceptada.'),
          ban_matches=0,
          decided_at=now()
      where id=new.case_id;
    end if;
    insert into public.notifications(profile_id,notification_type,title,body,reference_id,href)
    values (new.appellant_profile_id,'appeal_resolution','Tu apelación fue resuelta',
      coalesce(new.resolution,'Consulta el expediente para ver la resolución.'),new.id,'/discipline/'||new.case_id::text)
    on conflict (profile_id,notification_type,reference_id) do nothing;
  end if;
  return new;
end;
$$;
revoke all on function private.nexus_notify_appeal_resolution() from public,anon,authenticated;

create or replace function private.nexus_notify_competition_media()
returns trigger
language plpgsql
security definer
set search_path = public, private, pg_temp
as $$
begin
  if new.published then
    insert into public.notifications(profile_id,notification_type,title,body,reference_id,href)
    select distinct tm.profile_id,'competition_media',new.title,
      left(coalesce(new.description,new.url),1000),new.id,'/competitions/'||new.competition_id::text
    from public.competition_entries ce
    join public.team_members tm on tm.team_id=ce.team_id
    where ce.competition_id=new.competition_id
    on conflict (profile_id,notification_type,reference_id) do nothing;
  end if;
  return new;
end;
$$;
revoke all on function private.nexus_notify_competition_media() from public,anon,authenticated;
drop trigger if exists nexus_competition_media_notification on public.competition_media;
create trigger nexus_competition_media_notification
  after insert on public.competition_media
  for each row execute function private.nexus_notify_competition_media();

comment on table public.competition_media is 'Official competition streams, press releases, articles and highlights; only verified HTTPS links are published.';
