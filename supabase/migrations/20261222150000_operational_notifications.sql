-- Operational inbox notifications for scouting and temporary player loans.
create or replace function private.nexus_notify_scouting_invitation()
returns trigger
language plpgsql
security definer
set search_path=public,private,pg_temp
as $$
declare
  v_profile uuid;
begin
  select profile_id into v_profile from public.scouting_profiles where id=new.scouting_profile_id;
  if v_profile is not null then
    insert into public.notifications(profile_id,notification_type,title,body,reference_id,href)
    values(v_profile,'scouting_invitation','Invitación a prueba',
      left(new.message,1000),new.id,'/operations')
    on conflict(profile_id,notification_type,reference_id) do nothing;
  end if;
  return new;
end;
$$;
revoke all on function private.nexus_notify_scouting_invitation() from public,anon,authenticated;
drop trigger if exists nexus_scouting_invitation_notification on public.scouting_requests;
create trigger nexus_scouting_invitation_notification
  after insert on public.scouting_requests
  for each row execute function private.nexus_notify_scouting_invitation();

create or replace function private.nexus_notify_scouting_response()
returns trigger
language plpgsql
security definer
set search_path=public,private,pg_temp
as $$
begin
  if new.status is distinct from old.status and new.status in ('accepted','rejected') then
    insert into public.notifications(profile_id,notification_type,title,body,reference_id,href)
    values(new.requested_by,'scouting_response',
      case when new.status='accepted' then 'Invitación de prueba aceptada' else 'Invitación de prueba rechazada' end,
      coalesce(new.response,'El jugador respondió a tu invitación.'),new.id,'/operations')
    on conflict(profile_id,notification_type,reference_id) do nothing;
  end if;
  return new;
end;
$$;
revoke all on function private.nexus_notify_scouting_response() from public,anon,authenticated;
drop trigger if exists nexus_scouting_response_notification on public.scouting_requests;
create trigger nexus_scouting_response_notification
  after update on public.scouting_requests
  for each row execute function private.nexus_notify_scouting_response();

create or replace function private.nexus_notify_player_loan_status()
returns trigger
language plpgsql
security definer
set search_path=public,private,pg_temp
as $$
begin
  if new.status is distinct from old.status and new.status in ('approved','rejected','completed') then
    insert into public.notifications(profile_id,notification_type,title,body,reference_id,href)
    select distinct recipient.profile_id,'player_loan_status',
      case when new.status='approved' then 'Cesión aprobada' when new.status='completed' then 'Cesión finalizada' else 'Cesión rechazada' end,
      coalesce(new.terms,'La solicitud de cesión fue resuelta.'),new.id,'/operations'
    from (values(new.player_id),(new.requested_by)) as recipient(profile_id)
    where recipient.profile_id is not null
    on conflict(profile_id,notification_type,reference_id) do nothing;
  end if;
  return new;
end;
$$;
revoke all on function private.nexus_notify_player_loan_status() from public,anon,authenticated;
drop trigger if exists nexus_player_loan_status_notification on public.player_loans;
create trigger nexus_player_loan_status_notification
  after update on public.player_loans
  for each row execute function private.nexus_notify_player_loan_status();
