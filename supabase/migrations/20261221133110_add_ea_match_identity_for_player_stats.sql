alter table public.player_match_stats add column if not exists ea_match_id text;
create unique index if not exists player_match_stats_season_ea_match_player_uidx
on public.player_match_stats (season_id, ea_match_id, player_id);
