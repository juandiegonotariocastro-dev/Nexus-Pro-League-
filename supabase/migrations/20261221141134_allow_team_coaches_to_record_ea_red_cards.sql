create or replace function private.nexus_apply_ea_red_card(
 p_player_id uuid,p_reason text,p_date timestamptz,p_match_id text
) returns boolean
language plpgsql
security definer
set search_path to 'pg_catalog','public','private'
as $function$
begin
  if auth.uid() is null then raise exception 'Debes iniciar sesión.'; end if;
  if not private.is_nexus_admin() and not exists (
    select 1
    from public.team_members player_member
    join public.team_members coach_member on coach_member.team_id=player_member.team_id
    where player_member.profile_id=p_player_id
      and player_member.membership_role='player'
      and coach_member.profile_id=auth.uid()
      and coach_member.membership_role in ('head_coach','co_coach')
  ) then
    raise exception 'Solo el DT del equipo o administración puede registrar una expulsión.';
  end if;
  update public.profiles
  set red_card_ban=greatest(coalesce(red_card_ban,0),1),
      red_card_reason=coalesce(p_reason,'Expulsión detectada por EA FC 27'),
      red_card_date=p_date,
      red_card_source='EA FC 27',
      red_card_match_id=p_match_id
  where id=p_player_id;
  return found;
end;
$function$;
revoke all on function private.nexus_apply_ea_red_card(uuid,text,timestamptz,text) from public,anon;
grant execute on function private.nexus_apply_ea_red_card(uuid,text,timestamptz,text) to authenticated;

create or replace function public.nexus_apply_ea_red_card(
 p_player_id uuid,p_reason text,p_date timestamptz,p_match_id text
) returns boolean
language sql
security invoker
set search_path to 'pg_catalog','public','private'
as $function$
  select private.nexus_apply_ea_red_card(p_player_id,p_reason,p_date,p_match_id);
$function$;
revoke all on function public.nexus_apply_ea_red_card(uuid,text,timestamptz,text) from public,anon;
grant execute on function public.nexus_apply_ea_red_card(uuid,text,timestamptz,text) to authenticated;
