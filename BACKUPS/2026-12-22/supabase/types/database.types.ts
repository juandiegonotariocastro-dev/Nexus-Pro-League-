export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "17.2"
  }
  public: {
    Tables: {
      awards: {
        Row: {
          award_type: string
          created_at: string | null
          detail: string | null
          id: string
          profile_id: string | null
          season_id: string | null
          season_label: string | null
          team_id: string | null
          title: string
        }
        ComputedFields: never
        Insert: {
          award_type: string
          created_at?: string | null
          detail?: string | null
          id?: string
          profile_id?: string | null
          season_id?: string | null
          season_label?: string | null
          team_id?: string | null
          title: string
        }
        Update: {
          award_type?: string
          created_at?: string | null
          detail?: string | null
          id?: string
          profile_id?: string | null
          season_id?: string | null
          season_label?: string | null
          team_id?: string | null
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "awards_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "awards_season_id_fkey"
            columns: ["season_id"]
            isOneToOne: false
            referencedRelation: "seasons"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "awards_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
        ]
      }
      coach_applications: {
        Row: {
          created_at: string
          id: string
          profile_id: string
          requested_membership_role: string
          requested_team_name: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          status: string
          team_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          profile_id: string
          requested_membership_role?: string
          requested_team_name?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
          team_id?: string | null
        }
        Update: {
          created_at?: string
          id?: string
          profile_id?: string
          requested_membership_role?: string
          requested_team_name?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
          team_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "coach_applications_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "coach_applications_reviewed_by_fkey"
            columns: ["reviewed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "coach_applications_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
        ]
      }
      competition_entries: {
        Row: {
          competition_id: string
          id: string
          registered_at: string | null
          status: string
          team_id: string
        }
        ComputedFields: never
        Insert: {
          competition_id: string
          id?: string
          registered_at?: string | null
          status?: string
          team_id: string
        }
        Update: {
          competition_id?: string
          id?: string
          registered_at?: string | null
          status?: string
          team_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "competition_entries_competition_fk"
            columns: ["competition_id"]
            isOneToOne: false
            referencedRelation: "competitions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "competition_entries_team_fk"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
        ]
      }
      competition_group_teams: {
        Row: {
          group_id: string
          id: string
          team_id: string
        }
        ComputedFields: never
        Insert: {
          group_id: string
          id?: string
          team_id: string
        }
        Update: {
          group_id?: string
          id?: string
          team_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "competition_group_teams_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "competition_groups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "competition_group_teams_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
        ]
      }
      competition_groups: {
        Row: {
          competition_id: string
          created_at: string | null
          group_name: string
          id: string
        }
        ComputedFields: never
        Insert: {
          competition_id: string
          created_at?: string | null
          group_name: string
          id?: string
        }
        Update: {
          competition_id?: string
          created_at?: string | null
          group_name?: string
          id?: string
        }
        Relationships: [
          {
            foreignKeyName: "competition_groups_competition_id_fkey"
            columns: ["competition_id"]
            isOneToOne: false
            referencedRelation: "competitions"
            referencedColumns: ["id"]
          },
        ]
      }
      competition_qualifiers: {
        Row: {
          competition_id: string
          created_at: string
          draws: number
          goals_against: number
          goals_for: number
          id: string
          losses: number
          played: number
          points: number
          seed: number
          team_id: string
          wins: number
        }
        ComputedFields: never
        Insert: {
          competition_id: string
          created_at?: string
          draws?: number
          goals_against?: number
          goals_for?: number
          id?: string
          losses?: number
          played?: number
          points?: number
          seed: number
          team_id: string
          wins?: number
        }
        Update: {
          competition_id?: string
          created_at?: string
          draws?: number
          goals_against?: number
          goals_for?: number
          id?: string
          losses?: number
          played?: number
          points?: number
          seed?: number
          team_id?: string
          wins?: number
        }
        Relationships: [
          {
            foreignKeyName: "competition_qualifiers_competition_id_fkey"
            columns: ["competition_id"]
            isOneToOne: false
            referencedRelation: "competitions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "competition_qualifiers_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
        ]
      }
      competition_rounds: {
        Row: {
          competition_id: string
          created_at: string | null
          id: string
          round_name: string
          round_number: number
          round_stage: string
          scheduled_at: string | null
          status: string
        }
        ComputedFields: never
        Insert: {
          competition_id: string
          created_at?: string | null
          id?: string
          round_name: string
          round_number: number
          round_stage?: string
          scheduled_at?: string | null
          status?: string
        }
        Update: {
          competition_id?: string
          created_at?: string | null
          id?: string
          round_name?: string
          round_number?: number
          round_stage?: string
          scheduled_at?: string | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "competition_rounds_competition_id_fkey"
            columns: ["competition_id"]
            isOneToOne: false
            referencedRelation: "competitions"
            referencedColumns: ["id"]
          },
        ]
      }
      competitions: {
        Row: {
          bracket_size: number | null
          champion_team_id: string | null
          competition_type: string
          created_at: string | null
          format: string
          game_version: string
          group_matches: number
          id: string
          name: string
          qualifying_count: number | null
          random_draw: boolean
          season_id: string | null
          start_date: string | null
          status: string
        }
        ComputedFields: never
        Insert: {
          bracket_size?: number | null
          champion_team_id?: string | null
          competition_type: string
          created_at?: string | null
          format?: string
          game_version?: string
          group_matches?: number
          id?: string
          name: string
          qualifying_count?: number | null
          random_draw?: boolean
          season_id?: string | null
          start_date?: string | null
          status?: string
        }
        Update: {
          bracket_size?: number | null
          champion_team_id?: string | null
          competition_type?: string
          created_at?: string | null
          format?: string
          game_version?: string
          group_matches?: number
          id?: string
          name?: string
          qualifying_count?: number | null
          random_draw?: boolean
          season_id?: string | null
          start_date?: string | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "competitions_champion_team_id_fkey"
            columns: ["champion_team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "competitions_season_fk"
            columns: ["season_id"]
            isOneToOne: false
            referencedRelation: "seasons"
            referencedColumns: ["id"]
          },
        ]
      }
      draft_picks: {
        Row: {
          id: string
          pick_number: number
          player_id: string | null
          season_id: string | null
          selected_at: string | null
          team_id: string | null
        }
        ComputedFields: never
        Insert: {
          id?: string
          pick_number: number
          player_id?: string | null
          season_id?: string | null
          selected_at?: string | null
          team_id?: string | null
        }
        Update: {
          id?: string
          pick_number?: number
          player_id?: string | null
          season_id?: string | null
          selected_at?: string | null
          team_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "draft_picks_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "draft_picks_season_id_fkey"
            columns: ["season_id"]
            isOneToOne: false
            referencedRelation: "seasons"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "draft_picks_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
        ]
      }
      draft_registrations: {
        Row: {
          id: string
          profile_id: string | null
          registered_at: string | null
          season_id: string | null
          status: string | null
          withdrawal_deadline: string | null
        }
        ComputedFields: never
        Insert: {
          id?: string
          profile_id?: string | null
          registered_at?: string | null
          season_id?: string | null
          status?: string | null
          withdrawal_deadline?: string | null
        }
        Update: {
          id?: string
          profile_id?: string | null
          registered_at?: string | null
          season_id?: string | null
          status?: string | null
          withdrawal_deadline?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "draft_registrations_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "draft_registrations_season_id_fkey"
            columns: ["season_id"]
            isOneToOne: false
            referencedRelation: "seasons"
            referencedColumns: ["id"]
          },
        ]
      }
      draft_team_order: {
        Row: {
          created_at: string
          created_by: string | null
          draw_position: number
          id: string
          season_id: string
          team_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          draw_position: number
          id?: string
          season_id: string
          team_id: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          draw_position?: number
          id?: string
          season_id?: string
          team_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "draft_team_order_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "draft_team_order_season_id_fkey"
            columns: ["season_id"]
            isOneToOne: false
            referencedRelation: "seasons"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "draft_team_order_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
        ]
      }
      league_fixtures: {
        Row: {
          away_team_id: string
          created_at: string | null
          home_team_id: string
          id: string
          leg: number
          match_id: string | null
          round_number: number
          season_id: string
          status: string
        }
        ComputedFields: never
        Insert: {
          away_team_id: string
          created_at?: string | null
          home_team_id: string
          id?: string
          leg: number
          match_id?: string | null
          round_number: number
          season_id: string
          status?: string
        }
        Update: {
          away_team_id?: string
          created_at?: string | null
          home_team_id?: string
          id?: string
          leg?: number
          match_id?: string | null
          round_number?: number
          season_id?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "league_fixtures_away_team_id_fkey"
            columns: ["away_team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "league_fixtures_home_team_id_fkey"
            columns: ["home_team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "league_fixtures_match_id_fkey"
            columns: ["match_id"]
            isOneToOne: false
            referencedRelation: "matches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "league_fixtures_season_id_fkey"
            columns: ["season_id"]
            isOneToOne: false
            referencedRelation: "seasons"
            referencedColumns: ["id"]
          },
        ]
      }
      league_playoffs: {
        Row: {
          created_at: string | null
          id: string
          round_name: string
          season_id: string
          status: string
          team_a_id: string
          team_a_position: number
          team_b_id: string
          team_b_position: number
          winner_team_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          id?: string
          round_name: string
          season_id: string
          status?: string
          team_a_id: string
          team_a_position: number
          team_b_id: string
          team_b_position: number
          winner_team_id?: string | null
        }
        Update: {
          created_at?: string | null
          id?: string
          round_name?: string
          season_id?: string
          status?: string
          team_a_id?: string
          team_a_position?: number
          team_b_id?: string
          team_b_position?: number
          winner_team_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "league_playoffs_season_id_fkey"
            columns: ["season_id"]
            isOneToOne: false
            referencedRelation: "seasons"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "league_playoffs_team_a_id_fkey"
            columns: ["team_a_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "league_playoffs_team_b_id_fkey"
            columns: ["team_b_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "league_playoffs_winner_team_id_fkey"
            columns: ["winner_team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
        ]
      }
      league_settings: {
        Row: {
          competition_name: string
          created_at: string | null
          draft_current_turn: number
          draft_duration_seconds: number
          draft_mode: string
          draft_remaining_seconds: number
          draft_rounds: number
          draft_start_at: string | null
          draft_started: boolean
          draft_timeout_mode: string
          draft_turn_started_at: string | null
          final_format: string
          final_wins_required: number
          id: string
          playoff_qualified_teams: number
          playoff_rounds_format: string
          regular_season_format: string
          season_end: string | null
          season_id: string
          season_start: string | null
          tiebreaker_rule: string
          withdraw_window_hours: number
        }
        ComputedFields: never
        Insert: {
          competition_name?: string
          created_at?: string | null
          draft_current_turn?: number
          draft_duration_seconds?: number
          draft_mode?: string
          draft_remaining_seconds?: number
          draft_rounds?: number
          draft_start_at?: string | null
          draft_started?: boolean
          draft_timeout_mode?: string
          draft_turn_started_at?: string | null
          final_format?: string
          final_wins_required?: number
          id?: string
          playoff_qualified_teams?: number
          playoff_rounds_format?: string
          regular_season_format?: string
          season_end?: string | null
          season_id: string
          season_start?: string | null
          tiebreaker_rule?: string
          withdraw_window_hours?: number
        }
        Update: {
          competition_name?: string
          created_at?: string | null
          draft_current_turn?: number
          draft_duration_seconds?: number
          draft_mode?: string
          draft_remaining_seconds?: number
          draft_rounds?: number
          draft_start_at?: string | null
          draft_started?: boolean
          draft_timeout_mode?: string
          draft_turn_started_at?: string | null
          final_format?: string
          final_wins_required?: number
          id?: string
          playoff_qualified_teams?: number
          playoff_rounds_format?: string
          regular_season_format?: string
          season_end?: string | null
          season_id?: string
          season_start?: string | null
          tiebreaker_rule?: string
          withdraw_window_hours?: number
        }
        Relationships: [
          {
            foreignKeyName: "league_settings_season_id_fkey"
            columns: ["season_id"]
            isOneToOne: true
            referencedRelation: "seasons"
            referencedColumns: ["id"]
          },
        ]
      }
      league_standings: {
        Row: {
          drawn: number
          goal_difference: number
          goals_against: number
          goals_for: number
          id: string
          lost: number
          played: number
          points: number
          position: number | null
          season_id: string
          team_id: string
          won: number
        }
        ComputedFields: never
        Insert: {
          drawn?: number
          goal_difference?: number
          goals_against?: number
          goals_for?: number
          id?: string
          lost?: number
          played?: number
          points?: number
          position?: number | null
          season_id: string
          team_id: string
          won?: number
        }
        Update: {
          drawn?: number
          goal_difference?: number
          goals_against?: number
          goals_for?: number
          id?: string
          lost?: number
          played?: number
          points?: number
          position?: number | null
          season_id?: string
          team_id?: string
          won?: number
        }
        Relationships: [
          {
            foreignKeyName: "league_standings_season_id_fkey"
            columns: ["season_id"]
            isOneToOne: false
            referencedRelation: "seasons"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "league_standings_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
        ]
      }
      league_transfers: {
        Row: {
          created_at: string
          from_team_id: string | null
          id: string
          movement_type: string
          player_id: string
          requested_by: string
          reviewed_at: string | null
          reviewed_by: string | null
          season_id: string
          status: string
          to_team_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          from_team_id?: string | null
          id?: string
          movement_type?: string
          player_id: string
          requested_by: string
          reviewed_at?: string | null
          reviewed_by?: string | null
          season_id: string
          status?: string
          to_team_id?: string | null
        }
        Update: {
          created_at?: string
          from_team_id?: string | null
          id?: string
          movement_type?: string
          player_id?: string
          requested_by?: string
          reviewed_at?: string | null
          reviewed_by?: string | null
          season_id?: string
          status?: string
          to_team_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "league_transfers_from_team_id_fkey"
            columns: ["from_team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "league_transfers_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "league_transfers_requested_by_fkey"
            columns: ["requested_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "league_transfers_reviewed_by_fkey"
            columns: ["reviewed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "league_transfers_season_id_fkey"
            columns: ["season_id"]
            isOneToOne: false
            referencedRelation: "seasons"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "league_transfers_to_team_id_fkey"
            columns: ["to_team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
        ]
      }
      match_team_lineups: {
        Row: {
          formation_name: string
          id: string
          match_id: string
          slots: NonNullable<Json>
          submitted_by: string
          team_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          formation_name: string
          id?: string
          match_id: string
          slots?: NonNullable<Json>
          submitted_by: string
          team_id: string
          updated_at?: string
        }
        Update: {
          formation_name?: string
          id?: string
          match_id?: string
          slots?: NonNullable<Json>
          submitted_by?: string
          team_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "match_team_lineups_match_id_fkey"
            columns: ["match_id"]
            isOneToOne: false
            referencedRelation: "matches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "match_team_lineups_submitted_by_fkey"
            columns: ["submitted_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "match_team_lineups_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
        ]
      }
      match_team_reports: {
        Row: {
          confirmed_at: string | null
          confirmed_by: string | null
          disputed_reason: string | null
          goals_against: number
          goals_for: number
          id: string
          match_id: string
          player_stats: NonNullable<Json>
          reported_by: string
          status: string
          submitted_at: string
          team_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          confirmed_at?: string | null
          confirmed_by?: string | null
          disputed_reason?: string | null
          goals_against: number
          goals_for: number
          id?: string
          match_id: string
          player_stats?: NonNullable<Json>
          reported_by: string
          status?: string
          submitted_at?: string
          team_id: string
          updated_at?: string
        }
        Update: {
          confirmed_at?: string | null
          confirmed_by?: string | null
          disputed_reason?: string | null
          goals_against?: number
          goals_for?: number
          id?: string
          match_id?: string
          player_stats?: NonNullable<Json>
          reported_by?: string
          status?: string
          submitted_at?: string
          team_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "match_team_reports_confirmed_by_fkey"
            columns: ["confirmed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "match_team_reports_match_id_fkey"
            columns: ["match_id"]
            isOneToOne: false
            referencedRelation: "matches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "match_team_reports_reported_by_fkey"
            columns: ["reported_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "match_team_reports_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
        ]
      }
      matches: {
        Row: {
          away_goals: number | null
          away_team_id: string | null
          competition_group_id: string | null
          competition_id: string | null
          competition_round_id: string | null
          home_goals: number | null
          home_team_id: string | null
          id: string
          match_date: string | null
          match_number: number | null
          playoff_match_id: string | null
          season_id: string | null
          status: string | null
          winner_team_id: string | null
        }
        ComputedFields: never
        Insert: {
          away_goals?: number | null
          away_team_id?: string | null
          competition_group_id?: string | null
          competition_id?: string | null
          competition_round_id?: string | null
          home_goals?: number | null
          home_team_id?: string | null
          id?: string
          match_date?: string | null
          match_number?: number | null
          playoff_match_id?: string | null
          season_id?: string | null
          status?: string | null
          winner_team_id?: string | null
        }
        Update: {
          away_goals?: number | null
          away_team_id?: string | null
          competition_group_id?: string | null
          competition_id?: string | null
          competition_round_id?: string | null
          home_goals?: number | null
          home_team_id?: string | null
          id?: string
          match_date?: string | null
          match_number?: number | null
          playoff_match_id?: string | null
          season_id?: string | null
          status?: string | null
          winner_team_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "matches_away_team_id_fkey"
            columns: ["away_team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "matches_competition_fk"
            columns: ["competition_id"]
            isOneToOne: false
            referencedRelation: "competitions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "matches_competition_group_id_fkey"
            columns: ["competition_group_id"]
            isOneToOne: false
            referencedRelation: "competition_groups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "matches_competition_round_id_fkey"
            columns: ["competition_round_id"]
            isOneToOne: false
            referencedRelation: "competition_rounds"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "matches_home_team_id_fkey"
            columns: ["home_team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "matches_playoff_match_id_fkey"
            columns: ["playoff_match_id"]
            isOneToOne: false
            referencedRelation: "playoff_matches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "matches_season_id_fkey"
            columns: ["season_id"]
            isOneToOne: false
            referencedRelation: "seasons"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "matches_winner_team_id_fkey"
            columns: ["winner_team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
        ]
      }
      nexus_app_state: {
        Row: {
          id: string
          state: NonNullable<Json>
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          id: string
          state?: NonNullable<Json>
          updated_at?: string | null
        }
        Update: {
          id?: string
          state?: NonNullable<Json>
          updated_at?: string | null
        }
        Relationships: []
      }
      nexus_test: {
        Row: {
          id: number
        }
        ComputedFields: never
        Insert: {
          id: number
        }
        Update: {
          id?: number
        }
        Relationships: []
      }
      player_match_stats: {
        Row: {
          assists: number | null
          clean_sheets_def: number | null
          clean_sheets_gk: number | null
          ea_match_id: string | null
          goals: number | null
          id: string
          match_id: string | null
          match_played_at: string | null
          mvp: boolean | null
          player_id: string | null
          rating: number | null
          red_cards: number
          round_label: string | null
          season_id: string | null
          source: string | null
        }
        ComputedFields: never
        Insert: {
          assists?: number | null
          clean_sheets_def?: number | null
          clean_sheets_gk?: number | null
          ea_match_id?: string | null
          goals?: number | null
          id?: string
          match_id?: string | null
          match_played_at?: string | null
          mvp?: boolean | null
          player_id?: string | null
          rating?: number | null
          red_cards?: number
          round_label?: string | null
          season_id?: string | null
          source?: string | null
        }
        Update: {
          assists?: number | null
          clean_sheets_def?: number | null
          clean_sheets_gk?: number | null
          ea_match_id?: string | null
          goals?: number | null
          id?: string
          match_id?: string | null
          match_played_at?: string | null
          mvp?: boolean | null
          player_id?: string | null
          rating?: number | null
          red_cards?: number
          round_label?: string | null
          season_id?: string | null
          source?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "player_match_stats_match_id_fkey"
            columns: ["match_id"]
            isOneToOne: false
            referencedRelation: "matches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "player_match_stats_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "player_match_stats_season_id_fkey"
            columns: ["season_id"]
            isOneToOne: false
            referencedRelation: "seasons"
            referencedColumns: ["id"]
          },
        ]
      }
      player_memberships: {
        Row: {
          billing_interval: string
          created_at: string
          ends_at: string | null
          id: string
          payment_provider: string | null
          plan_code: string
          price_mxn: number
          profile_id: string
          provider_reference: string | null
          starts_at: string | null
          status: string
        }
        ComputedFields: never
        Insert: {
          billing_interval?: string
          created_at?: string
          ends_at?: string | null
          id?: string
          payment_provider?: string | null
          plan_code?: string
          price_mxn?: number
          profile_id: string
          provider_reference?: string | null
          starts_at?: string | null
          status?: string
        }
        Update: {
          billing_interval?: string
          created_at?: string
          ends_at?: string | null
          id?: string
          payment_provider?: string | null
          plan_code?: string
          price_mxn?: number
          profile_id?: string
          provider_reference?: string | null
          starts_at?: string | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "player_memberships_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      playoff_matches: {
        Row: {
          away_goals: number | null
          away_team_id: string
          created_at: string | null
          home_goals: number | null
          home_team_id: string
          id: string
          match_number: number
          playoff_id: string
          status: string
        }
        ComputedFields: never
        Insert: {
          away_goals?: number | null
          away_team_id: string
          created_at?: string | null
          home_goals?: number | null
          home_team_id: string
          id?: string
          match_number: number
          playoff_id: string
          status?: string
        }
        Update: {
          away_goals?: number | null
          away_team_id?: string
          created_at?: string | null
          home_goals?: number | null
          home_team_id?: string
          id?: string
          match_number?: number
          playoff_id?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "playoff_matches_away_team_id_fkey"
            columns: ["away_team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "playoff_matches_home_team_id_fkey"
            columns: ["home_team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "playoff_matches_playoff_id_fkey"
            columns: ["playoff_id"]
            isOneToOne: false
            referencedRelation: "league_playoffs"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          coach_approved: boolean
          created_at: string | null
          ea_id: string | null
          gamertag: string
          id: string
          jersey_number: number | null
          primary_position: string | null
          red_card_ban: number
          red_card_date: string | null
          red_card_match_id: string | null
          red_card_reason: string | null
          red_card_source: string | null
          role: string
          secondary_position: string | null
        }
        ComputedFields: never
        Insert: {
          coach_approved?: boolean
          created_at?: string | null
          ea_id?: string | null
          gamertag: string
          id: string
          jersey_number?: number | null
          primary_position?: string | null
          red_card_ban?: number
          red_card_date?: string | null
          red_card_match_id?: string | null
          red_card_reason?: string | null
          red_card_source?: string | null
          role?: string
          secondary_position?: string | null
        }
        Update: {
          coach_approved?: boolean
          created_at?: string | null
          ea_id?: string | null
          gamertag?: string
          id?: string
          jersey_number?: number | null
          primary_position?: string | null
          red_card_ban?: number
          red_card_date?: string | null
          red_card_match_id?: string | null
          red_card_reason?: string | null
          red_card_source?: string | null
          role?: string
          secondary_position?: string | null
        }
        Relationships: []
      }
      seasons: {
        Row: {
          created_at: string | null
          id: string
          name: string
          status: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          id?: string
          name: string
          status?: string | null
        }
        Update: {
          created_at?: string | null
          id?: string
          name?: string
          status?: string | null
        }
        Relationships: []
      }
      team_extra_slots: {
        Row: {
          created_at: string
          id: string
          payment_provider: string | null
          provider_reference: string | null
          quantity: number
          status: string
          team_id: string
          unit_price_mxn: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          payment_provider?: string | null
          provider_reference?: string | null
          quantity: number
          status?: string
          team_id: string
          unit_price_mxn?: number
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          payment_provider?: string | null
          provider_reference?: string | null
          quantity?: number
          status?: string
          team_id?: string
          unit_price_mxn?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "team_extra_slots_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: true
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
        ]
      }
      team_members: {
        Row: {
          created_at: string | null
          id: string
          membership_role: string
          profile_id: string | null
          team_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          id?: string
          membership_role: string
          profile_id?: string | null
          team_id?: string | null
        }
        Update: {
          created_at?: string | null
          id?: string
          membership_role?: string
          profile_id?: string | null
          team_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "team_members_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "team_members_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
        ]
      }
      team_of_week_selections: {
        Row: {
          created_at: string
          formation_slot: string | null
          id: string
          position: string
          profile_id: string
          round_label: string | null
          season_id: string
          team_id: string | null
          week_start: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          formation_slot?: string | null
          id?: string
          position: string
          profile_id: string
          round_label?: string | null
          season_id: string
          team_id?: string | null
          week_start: string
        }
        Update: {
          created_at?: string
          formation_slot?: string | null
          id?: string
          position?: string
          profile_id?: string
          round_label?: string | null
          season_id?: string
          team_id?: string | null
          week_start?: string
        }
        Relationships: [
          {
            foreignKeyName: "team_of_week_selections_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "team_of_week_selections_season_id_fkey"
            columns: ["season_id"]
            isOneToOne: false
            referencedRelation: "seasons"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "team_of_week_selections_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
        ]
      }
      teams: {
        Row: {
          approval_status: string
          badge_url: string | null
          created_at: string | null
          created_by: string | null
          ea_club_id: string | null
          ea_platform: string | null
          id: string
          name: string
        }
        ComputedFields: never
        Insert: {
          approval_status?: string
          badge_url?: string | null
          created_at?: string | null
          created_by?: string | null
          ea_club_id?: string | null
          ea_platform?: string | null
          id?: string
          name: string
        }
        Update: {
          approval_status?: string
          badge_url?: string | null
          created_at?: string | null
          created_by?: string | null
          ea_club_id?: string | null
          ea_platform?: string | null
          id?: string
          name?: string
        }
        Relationships: [
          {
            foreignKeyName: "teams_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      public_player_directory: {
        Row: {
          gamertag: string | null
          id: string | null
          jersey_number: number | null
          membership_role: string | null
          primary_position: string | null
          secondary_position: string | null
          team_badge_url: string | null
          team_id: string | null
          team_name: string | null
        }
        ComputedFields: never
        Relationships: []
      }
    }
    Functions: {
      generate_league_calendar: {
        Args: { p_season_id: string }
        Returns: number
      }
      generate_league_quarterfinals: {
        Args: { p_season_id: string }
        Returns: number
      }
      generate_quarterfinal_matches: {
        Args: { p_season_id: string }
        Returns: number
      }
      nexus_advance_relampago: {
        Args: { p_competition_id: string }
        Returns: Json
      }
      nexus_apply_ea_red_card: {
        Args: {
          p_date: string
          p_match_id: string
          p_player_id: string
          p_reason: string
        }
        Returns: boolean
      }
      nexus_clear_player_suspension: {
        Args: { p_player_id: string }
        Returns: boolean
      }
      nexus_confirm_opponent_match_report: {
        Args: { p_match_id: string }
        Returns: Json
      }
      nexus_create_relampago: {
        Args: {
          p_name: string
          p_season_id: string
          p_start_date?: string
          p_team_ids: string[]
          p_type: string
        }
        Returns: string
      }
      nexus_create_team: {
        Args: {
          p_badge_url?: string
          p_ea_club_id?: string
          p_ea_platform?: string
          p_name: string
        }
        Returns: string
      }
      nexus_dispute_opponent_match_report: {
        Args: { p_match_id: string; p_reason: string }
        Returns: Json
      }
      nexus_generate_draft_order: {
        Args: { p_season_id: string }
        Returns: {
          draw_position: number
          team_id: string
          team_name: string
        }[]
      }
      nexus_generate_league_fixtures: {
        Args: { p_season_id: string }
        Returns: number
      }
      nexus_generate_playoffs: {
        Args: { p_season_id: string }
        Returns: number
      }
      nexus_process_transfer: {
        Args: { p_approve: boolean; p_transfer_id: string }
        Returns: string
      }
      nexus_record_draft_pick: {
        Args: {
          p_pick_number: number
          p_player_id: string
          p_season_id: string
          p_team_id: string
        }
        Returns: {
          id: string
          pick_number: number
          player_id: string
          team_id: string
        }[]
      }
      nexus_record_playoff_match: {
        Args: { p_away_goals: number; p_home_goals: number; p_match_id: string }
        Returns: string
      }
      nexus_request_extra_slots: {
        Args: { p_quantity: number }
        Returns: string
      }
      nexus_request_premium: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      nexus_save_match_lineup: {
        Args: { p_formation_name: string; p_match_id: string; p_slots: Json }
        Returns: string
      }
      nexus_submit_team_match_report: {
        Args: {
          p_goals_against: number
          p_goals_for: number
          p_match_id: string
          p_player_stats?: Json
        }
        Returns: string
      }
      nexus_undo_draft_pick: { Args: { p_pick_id: string }; Returns: boolean }
      refresh_league_standings: {
        Args: { p_season_id: string }
        Returns: undefined
      }
      test_nexus: { Args: Record<PropertyKey, never>; Returns: string }
      test_nexus_plpgsql: { Args: Record<PropertyKey, never>; Returns: number }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {},
  },
} as const
