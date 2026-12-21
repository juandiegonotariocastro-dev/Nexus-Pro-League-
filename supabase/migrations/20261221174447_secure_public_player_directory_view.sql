create or replace function private.public_player_directory_data()
returns table(
  id uuid,
  gamertag text,
  primary_position text,
  secondary_position text,
  jersey_number integer,
  team_id uuid,
  team_name text,
  team_badge_url text,
  membership_role text
)
language sql
stable
security definer
set search_path to 'pg_catalog','public'
as $function$
  select
    p.id,
    p.gamertag,
    p.primary_position,
    p.secondary_position,
    p.jersey_number,
    tm.team_id,
    t.name as team_name,
    t.badge_url as team_badge_url,
    tm.membership_role
  from public.profiles p
  left join lateral (
    select m.team_id,m.membership_role
    from public.team_members m
    where m.profile_id=p.id
    order by case m.membership_role
      when 'head_coach' then 1
      when 'co_coach' then 2
      else 3
    end, m.created_at desc
    limit 1
  ) tm on true
  left join public.teams t
    on t.id=tm.team_id and t.approval_status='approved'
  where p.role='player';
$function$;

grant usage on schema private to anon,authenticated;
revoke all on function private.public_player_directory_data() from public;
grant execute on function private.public_player_directory_data() to anon,authenticated;

create or replace view public.public_player_directory
with (security_invoker=true)
as select * from private.public_player_directory_data();

grant select on public.public_player_directory to anon,authenticated;
