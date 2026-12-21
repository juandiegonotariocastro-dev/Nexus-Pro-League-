do $$
declare v_def text;
begin
 v_def:=pg_get_functiondef('public.nexus_advance_relampago(uuid)'::regprocedure);
 v_def:=replace(v_def,'select val from (','select z.val from (');
 v_def:=replace(v_def,'order by seq','order by z.seq');
 execute v_def;
end $$;
