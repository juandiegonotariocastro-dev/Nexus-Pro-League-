-- NEXUS PRO LEAGUE
-- Isolate authenticated SECURITY DEFINER implementations from the exposed public API.
-- Each existing public RPC keeps its name, argument names/defaults and return type as
-- a SECURITY INVOKER wrapper. The privileged implementation is moved to private.
-- The wrapper calls the private implementation; private schema is not exposed by
-- the Supabase Data API. Execute grants are limited to authenticated/service_role.

begin;

do $migration$
declare
  f record;
  call_list text;
  body_sql text;
begin
  for f in
    select p.oid,
           p.proname,
           pg_get_function_identity_arguments(p.oid) as identity_args,
           pg_get_function_arguments(p.oid) as full_args,
           pg_get_function_result(p.oid) as result_type,
           p.proretset,
           p.pronargs
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.prosecdef
      and has_function_privilege('authenticated', p.oid, 'EXECUTE')
      and p.prokind = 'f'
    order by p.proname
  loop
    execute format('alter function %s set schema private', f.oid::regprocedure);

    if f.pronargs > 0 then
      select string_agg('$' || g.i::text, ', ' order by g.i)
      into call_list
      from generate_series(1, f.pronargs) as g(i);
    else
      call_list := '';
    end if;

    if f.proretset then
      body_sql := format('select * from private.%I(%s)', f.proname, call_list);
    else
      body_sql := format('select private.%I(%s)', f.proname, call_list);
    end if;

    execute format(
      'create function public.%I(%s) returns %s language sql security invoker set search_path = pg_catalog, private as %L',
      f.proname, f.full_args, f.result_type, body_sql
    );

    execute format('revoke all on function private.%I(%s) from public', f.proname, f.identity_args);
    execute format('revoke all on function private.%I(%s) from anon', f.proname, f.identity_args);
    execute format('grant execute on function private.%I(%s) to authenticated, service_role', f.proname, f.identity_args);

    execute format('revoke all on function public.%I(%s) from public', f.proname, f.identity_args);
    execute format('revoke all on function public.%I(%s) from anon', f.proname, f.identity_args);
    execute format('grant execute on function public.%I(%s) to authenticated, service_role', f.proname, f.identity_args);
  end loop;
end
$migration$;

commit;
