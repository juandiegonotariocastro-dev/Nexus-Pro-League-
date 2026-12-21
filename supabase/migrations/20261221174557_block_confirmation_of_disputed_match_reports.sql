create or replace function private.nexus_prevent_confirming_disputed_match_report()
returns trigger
language plpgsql
set search_path to 'pg_catalog','public','private'
as $function$
begin
  if old.status='disputed' and new.status='confirmed' then
    raise exception 'Este acta fue disputada. El DT que la envió debe corregirla antes de que pueda confirmarse.';
  end if;
  return new;
end;
$function$;

drop trigger if exists nexus_prevent_confirming_disputed_match_report on public.match_team_reports;
create trigger nexus_prevent_confirming_disputed_match_report
before update of status on public.match_team_reports
for each row
when (old.status='disputed' and new.status='confirmed')
execute function private.nexus_prevent_confirming_disputed_match_report();
