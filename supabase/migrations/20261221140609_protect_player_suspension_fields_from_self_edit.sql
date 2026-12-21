create or replace function private.nexus_guard_player_suspension_fields()
returns trigger
language plpgsql
set search_path to 'pg_catalog','public','private'
as $function$
begin
  if (
    new.red_card_ban is distinct from old.red_card_ban
    or new.red_card_reason is distinct from old.red_card_reason
    or new.red_card_date is distinct from old.red_card_date
    or new.red_card_source is distinct from old.red_card_source
    or new.red_card_match_id is distinct from old.red_card_match_id
  ) and current_user not in ('postgres','service_role') and not private.is_nexus_admin() then
    raise exception 'Solo administración o el flujo autorizado de sanciones puede modificar estos campos.';
  end if;
  return new;
end;
$function$;

drop trigger if exists nexus_guard_player_suspension_fields on public.profiles;
create trigger nexus_guard_player_suspension_fields
before update on public.profiles
for each row execute function private.nexus_guard_player_suspension_fields();
