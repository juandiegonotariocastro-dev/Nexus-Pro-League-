-- Public metrics now honor underlying RLS; the profile-card seeder is trigger-only.
create or replace view public.nexus_public_player_metrics
with (security_invoker = true)
as
with player_totals as (
  select
    s.player_id,
    count(distinct s.match_id)::integer as matches_played,
    coalesce(sum(s.goals),0)::integer as goals,
    coalesce(sum(s.assists),0)::integer as assists,
    coalesce(sum(case when s.mvp then 1 else 0 end),0)::integer as mvp_count,
    coalesce(sum(coalesce(s.clean_sheets_gk,0)+coalesce(s.clean_sheets_def,0)),0)::integer as clean_sheets,
    coalesce(sum(s.red_cards),0)::integer as red_cards,
    round(avg(s.rating),2) as average_rating
  from public.player_match_stats s
  group by s.player_id
)
select
  p.id as player_id,
  p.gamertag,
  p.primary_position,
  p.secondary_position,
  p.jersey_number,
  p.avatar_url,
  p.team_id,
  p.team_name,
  p.team_badge_url,
  coalesce(pt.matches_played,0) as matches_played,
  coalesce(pt.goals,0) as goals,
  coalesce(pt.assists,0) as assists,
  coalesce(pt.mvp_count,0) as mvp_count,
  coalesce(pt.clean_sheets,0) as clean_sheets,
  coalesce(pt.red_cards,0) as red_cards,
  pt.average_rating
from public.public_player_directory p
left join player_totals pt on pt.player_id=p.id;

create or replace view public.nexus_public_team_metrics
with (security_invoker = true)
as
with team_matches as (
  select m.home_team_id as team_id,m.home_goals as goals_for,m.away_goals as goals_against
  from public.matches m where m.status='finished'
  union all
  select m.away_team_id as team_id,m.away_goals as goals_for,m.home_goals as goals_against
  from public.matches m where m.status='finished'
),
team_totals as (
  select
    tm.team_id,
    count(*)::integer as matches_played,
    count(*) filter(where tm.goals_for>tm.goals_against)::integer as wins,
    count(*) filter(where tm.goals_for=tm.goals_against)::integer as draws,
    count(*) filter(where tm.goals_for<tm.goals_against)::integer as losses,
    coalesce(sum(tm.goals_for),0)::integer as goals_for,
    coalesce(sum(tm.goals_against),0)::integer as goals_against,
    coalesce(sum(case when tm.goals_for>tm.goals_against then 3 when tm.goals_for=tm.goals_against then 1 else 0 end),0)::integer as points
  from team_matches tm group by tm.team_id
)
select
  t.id as team_id,
  t.name as team_name,
  t.badge_url as team_badge_url,
  coalesce(tt.matches_played,0) as matches_played,
  coalesce(tt.wins,0) as wins,
  coalesce(tt.draws,0) as draws,
  coalesce(tt.losses,0) as losses,
  coalesce(tt.goals_for,0) as goals_for,
  coalesce(tt.goals_against,0) as goals_against,
  coalesce(tt.goals_for,0)-coalesce(tt.goals_against,0) as goal_difference,
  coalesce(tt.points,0) as points,
  case when coalesce(tt.matches_played,0)=0 then null::numeric
       else round(100.0*tt.wins::numeric/tt.matches_played::numeric,1) end as win_rate
from public.teams t
left join team_totals tt on tt.team_id=t.id
where t.approval_status='approved';

-- This function is invoked by the profiles INSERT trigger, not through RPC.
revoke all on function public.nexus_seed_player_cards_for_future_editions() from public, anon, authenticated;
grant execute on function public.nexus_seed_player_cards_for_future_editions() to service_role;
