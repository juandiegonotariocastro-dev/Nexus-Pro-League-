alter table public.player_match_stats
  add column if not exists rating numeric(4,2),
  add column if not exists red_cards integer not null default 0,
  add column if not exists match_played_at timestamptz;

alter table public.profiles
  add column if not exists red_card_ban integer not null default 0,
  add column if not exists red_card_reason text,
  add column if not exists red_card_date timestamptz,
  add column if not exists red_card_source text,
  add column if not exists red_card_match_id text;

create or replace function public.nexus_clear_player_suspension(p_player_id uuid)
returns boolean
language plpgsql
security definer
set search_path to 'pg_catalog','public','private'
as $function$
begin
  if auth.uid() is null then
    raise exception 'Debes iniciar sesión.';
  end if;
  if not private.is_nexus_admin() and not exists (
    select 1
    from public.team_members player_member
    join public.team_members coach_member on coach_member.team_id=player_member.team_id
    where player_member.profile_id=p_player_id
      and player_member.membership_role='player'
      and coach_member.profile_id=auth.uid()
      and coach_member.membership_role in ('head_coach','co_coach')
  ) then
    raise exception 'Solo el DT del equipo o administración puede marcar la sanción como cumplida.';
  end if;
  update public.profiles
  set red_card_ban=0,red_card_reason=null,red_card_date=null,red_card_source=null,red_card_match_id=null
  where id=p_player_id;
  return found;
end;
$function$;

revoke all on function public.nexus_clear_player_suspension(uuid) from public, anon;
grant execute on function public.nexus_clear_player_suspension(uuid) to authenticated;
