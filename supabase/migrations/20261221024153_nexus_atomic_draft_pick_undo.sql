create or replace function public.nexus_undo_draft_pick(p_pick_id uuid)
returns boolean
language plpgsql
security invoker
set search_path = pg_catalog, public, private
as $$
declare
  v_pick public.draft_picks%rowtype;
begin
  if auth.uid() is null or not private.is_nexus_admin() then
    raise exception 'Solo el administrador puede deshacer una selección.';
  end if;
  select * into v_pick from public.draft_picks where id=p_pick_id for update;
  if not found then return false; end if;
  perform pg_advisory_xact_lock(hashtextextended(v_pick.season_id::text, 7319));
  delete from public.team_members
  where team_id=v_pick.team_id and profile_id=v_pick.player_id and membership_role='player';
  delete from public.draft_picks where id=v_pick.id;
  return true;
end;
$$;
revoke all on function public.nexus_undo_draft_pick(uuid) from public, anon;
grant execute on function public.nexus_undo_draft_pick(uuid) to authenticated;
