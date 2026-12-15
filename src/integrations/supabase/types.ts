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
    PostgrestVersion: "14.5"
  }
  public: {
    Tables: {
      admin_allowlist: {
        Row: {
          created_at: string
          email: string
          id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email: string
          id?: string
        }
        Update: {
          created_at?: string
          email?: string
          id?: string
        }
        Relationships: []
      }
      admin_excluded_browsers: {
        Row: {
          created_at: string
          visitor_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          visitor_id: string
        }
        Update: {
          created_at?: string
          visitor_id?: string
        }
        Relationships: []
      }
      analytics_events: {
        Row: {
          created_at: string
          event_type: string
          id: string
          metadata: Json | null
          room_code: string | null
          visitor_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          event_type: string
          id?: string
          metadata?: Json | null
          room_code?: string | null
          visitor_id?: string | null
        }
        Update: {
          created_at?: string
          event_type?: string
          id?: string
          metadata?: Json | null
          room_code?: string | null
          visitor_id?: string | null
        }
        Relationships: []
      }
      archive_replays: {
        Row: {
          peek_round: number | null
          played_at: string
          puzzle_number: number
          round_events: Json | null
          rounds_solved: number
          total_misses: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          peek_round?: number | null
          played_at?: string
          puzzle_number: number
          round_events?: Json | null
          rounds_solved: number
          total_misses: number
          user_id: string
        }
        Update: {
          peek_round?: number | null
          played_at?: string
          puzzle_number?: number
          round_events?: Json | null
          rounds_solved?: number
          total_misses?: number
          user_id?: string
        }
        Relationships: []
      }
      backup_runs: {
        Row: {
          bytes: number
          created_at: string
          error: string | null
          id: string
          kind: string
          object_path: string | null
          row_count: number
          run_date: string
          status: string
          table_name: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          bytes?: number
          created_at?: string
          error?: string | null
          id?: string
          kind?: string
          object_path?: string | null
          row_count?: number
          run_date?: string
          status?: string
          table_name: string
          updated_at?: string
        }
        Update: {
          bytes?: number
          created_at?: string
          error?: string | null
          id?: string
          kind?: string
          object_path?: string | null
          row_count?: number
          run_date?: string
          status?: string
          table_name?: string
          updated_at?: string
        }
        Relationships: []
      }
      blocked_display_names: {
        Row: {
          created_at: string
          normalized_name: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          normalized_name: string
        }
        Update: {
          created_at?: string
          normalized_name?: string
        }
        Relationships: []
      }
      board_hidden: {
        Row: {
          hidden_at: string
          hidden_by: string | null
          row_key: string
        }
        ComputedFields: never
        Insert: {
          hidden_at?: string
          hidden_by?: string | null
          row_key: string
        }
        Update: {
          hidden_at?: string
          hidden_by?: string | null
          row_key?: string
        }
        Relationships: []
      }
      board_names: {
        Row: {
          display_name: string
          updated_at: string
          visitor_id: string
        }
        ComputedFields: never
        Insert: {
          display_name: string
          updated_at?: string
          visitor_id: string
        }
        Update: {
          display_name?: string
          updated_at?: string
          visitor_id?: string
        }
        Relationships: []
      }
      claim_locks: {
        Row: {
          claim_window: number
          created_at: string
          game_id: string
          id: string
          player_seat: number
          room_id: string
        }
        ComputedFields: never
        Insert: {
          claim_window: number
          created_at?: string
          game_id: string
          id?: string
          player_seat: number
          room_id: string
        }
        Update: {
          claim_window?: number
          created_at?: string
          game_id?: string
          id?: string
          player_seat?: number
          room_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "claim_locks_room_id_fkey"
            columns: ["room_id"]
            isOneToOne: false
            referencedRelation: "rooms"
            referencedColumns: ["id"]
          },
        ]
      }
      classic_results: {
        Row: {
          app_version: string
          correct_claims: number
          created_at: string
          distinct_browsers: number | null
          distinct_users: number | null
          duration_ms: number
          end_reason: string | null
          ended_at: string
          game_id: string
          host_user_id: string | null
          host_visitor_id: string | null
          id: string
          is_solo: boolean
          player_count: number
          room_code: string | null
          rounds_played: number
          seat_identities: Json | null
          seats: NonNullable<Json>
          solo_player_correct: number | null
          solo_player_wrong: number | null
          solo_victory_ms: number | null
          started_at: string
          updated_at: string
          verified: boolean
          wrong_claims: number
        }
        ComputedFields: never
        Insert: {
          app_version?: string
          correct_claims?: number
          created_at?: string
          distinct_browsers?: number | null
          distinct_users?: number | null
          duration_ms?: number
          end_reason?: string | null
          ended_at: string
          game_id: string
          host_user_id?: string | null
          host_visitor_id?: string | null
          id?: string
          is_solo?: boolean
          player_count?: number
          room_code?: string | null
          rounds_played?: number
          seat_identities?: Json | null
          seats?: NonNullable<Json>
          solo_player_correct?: number | null
          solo_player_wrong?: number | null
          solo_victory_ms?: number | null
          started_at: string
          updated_at?: string
          verified?: boolean
          wrong_claims?: number
        }
        Update: {
          app_version?: string
          correct_claims?: number
          created_at?: string
          distinct_browsers?: number | null
          distinct_users?: number | null
          duration_ms?: number
          end_reason?: string | null
          ended_at?: string
          game_id?: string
          host_user_id?: string | null
          host_visitor_id?: string | null
          id?: string
          is_solo?: boolean
          player_count?: number
          room_code?: string | null
          rounds_played?: number
          seat_identities?: Json | null
          seats?: NonNullable<Json>
          solo_player_correct?: number | null
          solo_player_wrong?: number | null
          solo_victory_ms?: number | null
          started_at?: string
          updated_at?: string
          verified?: boolean
          wrong_claims?: number
        }
        Relationships: []
      }
      classic_timing_samples: {
        Row: {
          browser: string
          created_at: string
          dropped_frames: number | null
          host_to_send_ms: number | null
          id: string
          in_app_instagram: boolean
          kind: string
          long_frames: number | null
          role: string
          send_to_paint_ms: number | null
          surface: string | null
          tap_to_host_ms: number | null
          total_ms: number | null
          window_ms: number | null
        }
        ComputedFields: never
        Insert: {
          browser: string
          created_at?: string
          dropped_frames?: number | null
          host_to_send_ms?: number | null
          id?: string
          in_app_instagram?: boolean
          kind: string
          long_frames?: number | null
          role: string
          send_to_paint_ms?: number | null
          surface?: string | null
          tap_to_host_ms?: number | null
          total_ms?: number | null
          window_ms?: number | null
        }
        Update: {
          browser?: string
          created_at?: string
          dropped_frames?: number | null
          host_to_send_ms?: number | null
          id?: string
          in_app_instagram?: boolean
          kind?: string
          long_frames?: number | null
          role?: string
          send_to_paint_ms?: number | null
          surface?: string | null
          tap_to_host_ms?: number | null
          total_ms?: number | null
          window_ms?: number | null
        }
        Relationships: []
      }
      daily_events: {
        Row: {
          created_at: string
          event: string
          id: string
          props: Json | null
          puzzle_number: number | null
          referrer: string | null
          utm_source: string | null
          visitor_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          event: string
          id?: string
          props?: Json | null
          puzzle_number?: number | null
          referrer?: string | null
          utm_source?: string | null
          visitor_id: string
        }
        Update: {
          created_at?: string
          event?: string
          id?: string
          props?: Json | null
          puzzle_number?: number | null
          referrer?: string | null
          utm_source?: string | null
          visitor_id?: string
        }
        Relationships: []
      }
      daily_group_members: {
        Row: {
          display_name: string
          email: string | null
          group_id: string
          id: string
          joined_at: string
          user_id: string | null
          visitor_id: string
        }
        ComputedFields: never
        Insert: {
          display_name: string
          email?: string | null
          group_id: string
          id?: string
          joined_at?: string
          user_id?: string | null
          visitor_id: string
        }
        Update: {
          display_name?: string
          email?: string | null
          group_id?: string
          id?: string
          joined_at?: string
          user_id?: string | null
          visitor_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "daily_group_members_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "daily_groups"
            referencedColumns: ["id"]
          },
        ]
      }
      daily_groups: {
        Row: {
          code: string
          created_at: string
          created_by: string
          id: string
          name: string
        }
        ComputedFields: never
        Insert: {
          code: string
          created_at?: string
          created_by: string
          id?: string
          name: string
        }
        Update: {
          code?: string
          created_at?: string
          created_by?: string
          id?: string
          name?: string
        }
        Relationships: []
      }
      daily_results: {
        Row: {
          created_at: string
          elapsed_ms: number
          email: string | null
          id: string
          peek_used: boolean
          puzzle_date: string
          puzzle_number: number
          round_events: NonNullable<Json>
          rounds_solved: number
          run_id: string | null
          study_level: string
          total_misses: number
          user_id: string | null
          visitor_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          elapsed_ms?: number
          email?: string | null
          id?: string
          peek_used?: boolean
          puzzle_date: string
          puzzle_number: number
          round_events?: NonNullable<Json>
          rounds_solved?: number
          run_id?: string | null
          study_level?: string
          total_misses?: number
          user_id?: string | null
          visitor_id: string
        }
        Update: {
          created_at?: string
          elapsed_ms?: number
          email?: string | null
          id?: string
          peek_used?: boolean
          puzzle_date?: string
          puzzle_number?: number
          round_events?: NonNullable<Json>
          rounds_solved?: number
          run_id?: string | null
          study_level?: string
          total_misses?: number
          user_id?: string | null
          visitor_id?: string
        }
        Relationships: []
      }
      daily_results_scratch: {
        Row: {
          created_at: string
          elapsed_ms: number
          email: string | null
          id: string
          peek_used: boolean
          puzzle_date: string
          puzzle_number: number
          round_events: NonNullable<Json>
          rounds_solved: number
          total_misses: number
          visitor_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          elapsed_ms?: number
          email?: string | null
          id?: string
          peek_used?: boolean
          puzzle_date: string
          puzzle_number: number
          round_events?: NonNullable<Json>
          rounds_solved?: number
          total_misses?: number
          visitor_id: string
        }
        Update: {
          created_at?: string
          elapsed_ms?: number
          email?: string | null
          id?: string
          peek_used?: boolean
          puzzle_date?: string
          puzzle_number?: number
          round_events?: NonNullable<Json>
          rounds_solved?: number
          total_misses?: number
          visitor_id?: string
        }
        Relationships: []
      }
      daily_runs: {
        Row: {
          id: string
          puzzle_number: number
          started_at: string
          user_id: string | null
          visitor_id: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          puzzle_number: number
          started_at?: string
          user_id?: string | null
          visitor_id: string
        }
        Update: {
          id?: string
          puzzle_number?: number
          started_at?: string
          user_id?: string | null
          visitor_id?: string
        }
        Relationships: []
      }
      daily_subscribers: {
        Row: {
          created_at: string
          email: string
          id: string
          source: string
          synced_to_ac: boolean
          visitor_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email: string
          id?: string
          source?: string
          synced_to_ac?: boolean
          visitor_id?: string | null
        }
        Update: {
          created_at?: string
          email?: string
          id?: string
          source?: string
          synced_to_ac?: boolean
          visitor_id?: string | null
        }
        Relationships: []
      }
      email_send_log: {
        Row: {
          created_at: string
          error_message: string | null
          id: string
          message_id: string | null
          metadata: Json | null
          recipient_email: string
          status: string
          template_name: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          error_message?: string | null
          id?: string
          message_id?: string | null
          metadata?: Json | null
          recipient_email: string
          status: string
          template_name: string
        }
        Update: {
          created_at?: string
          error_message?: string | null
          id?: string
          message_id?: string | null
          metadata?: Json | null
          recipient_email?: string
          status?: string
          template_name?: string
        }
        Relationships: []
      }
      email_send_state: {
        Row: {
          auth_email_ttl_minutes: number
          batch_size: number
          id: number
          retry_after_until: string | null
          send_delay_ms: number
          transactional_email_ttl_minutes: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          auth_email_ttl_minutes?: number
          batch_size?: number
          id?: number
          retry_after_until?: string | null
          send_delay_ms?: number
          transactional_email_ttl_minutes?: number
          updated_at?: string
        }
        Update: {
          auth_email_ttl_minutes?: number
          batch_size?: number
          id?: number
          retry_after_until?: string | null
          send_delay_ms?: number
          transactional_email_ttl_minutes?: number
          updated_at?: string
        }
        Relationships: []
      }
      email_unsubscribe_tokens: {
        Row: {
          created_at: string
          email: string
          id: string
          token: string
          used_at: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email: string
          id?: string
          token: string
          used_at?: string | null
        }
        Update: {
          created_at?: string
          email?: string
          id?: string
          token?: string
          used_at?: string | null
        }
        Relationships: []
      }
      legacy_subscriber_links: {
        Row: {
          email: string
          snapshot_at: string
          subscribed_at: string
          visitor_id: string
        }
        ComputedFields: never
        Insert: {
          email: string
          snapshot_at?: string
          subscribed_at: string
          visitor_id: string
        }
        Update: {
          email?: string
          snapshot_at?: string
          subscribed_at?: string
          visitor_id?: string
        }
        Relationships: []
      }
      player_devices: {
        Row: {
          linked_at: string
          user_id: string
          visitor_id: string
        }
        ComputedFields: never
        Insert: {
          linked_at?: string
          user_id: string
          visitor_id: string
        }
        Update: {
          linked_at?: string
          user_id?: string
          visitor_id?: string
        }
        Relationships: []
      }
      player_hosted_tables: {
        Row: {
          created_at: string
          room_code: string
          room_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          room_code: string
          room_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          room_code?: string
          room_id?: string
          user_id?: string
        }
        Relationships: []
      }
      player_profiles: {
        Row: {
          created_at: string
          display_name: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          display_name: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          display_name?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      reminder_consents: {
        Row: {
          consented: boolean
          created_at: string
          email: string
          id: string
          source: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          consented: boolean
          created_at?: string
          email: string
          id?: string
          source?: string
          user_id: string
        }
        Update: {
          consented?: boolean
          created_at?: string
          email?: string
          id?: string
          source?: string
          user_id?: string
        }
        Relationships: []
      }
      room_members: {
        Row: {
          created_at: string
          display_name: string | null
          player_key: string
          pub_id: string | null
          room_id: string
          sign_pubkey: string | null
          user_id: string | null
          visitor_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          display_name?: string | null
          player_key: string
          pub_id?: string | null
          room_id: string
          sign_pubkey?: string | null
          user_id?: string | null
          visitor_id: string
        }
        Update: {
          created_at?: string
          display_name?: string | null
          player_key?: string
          pub_id?: string | null
          room_id?: string
          sign_pubkey?: string | null
          user_id?: string | null
          visitor_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "room_members_room_id_fkey"
            columns: ["room_id"]
            isOneToOne: false
            referencedRelation: "rooms"
            referencedColumns: ["id"]
          },
        ]
      }
      room_seats: {
        Row: {
          created_at: string
          display_name: string | null
          game_id: string
          id: string
          player_key: string | null
          pub_id: string | null
          room_id: string
          seat: number
          user_id: string | null
          visitor_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          display_name?: string | null
          game_id: string
          id?: string
          player_key?: string | null
          pub_id?: string | null
          room_id: string
          seat: number
          user_id?: string | null
          visitor_id: string
        }
        Update: {
          created_at?: string
          display_name?: string | null
          game_id?: string
          id?: string
          player_key?: string | null
          pub_id?: string | null
          room_id?: string
          seat?: number
          user_id?: string | null
          visitor_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "room_seats_room_id_fkey"
            columns: ["room_id"]
            isOneToOne: false
            referencedRelation: "rooms"
            referencedColumns: ["id"]
          },
        ]
      }
      rooms: {
        Row: {
          created_at: string
          host_key: string | null
          host_visitor_id: string
          id: string
          last_active_at: string
          room_code: string
          status: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          host_key?: string | null
          host_visitor_id: string
          id?: string
          last_active_at?: string
          room_code: string
          status?: string
        }
        Update: {
          created_at?: string
          host_key?: string | null
          host_visitor_id?: string
          id?: string
          last_active_at?: string
          room_code?: string
          status?: string
        }
        Relationships: []
      }
      solo_games: {
        Row: {
          finished_at: string | null
          id: string
          started_at: string
          user_id: string | null
          visitor_id: string | null
        }
        ComputedFields: never
        Insert: {
          finished_at?: string | null
          id?: string
          started_at?: string
          user_id?: string | null
          visitor_id?: string | null
        }
        Update: {
          finished_at?: string | null
          id?: string
          started_at?: string
          user_id?: string | null
          visitor_id?: string | null
        }
        Relationships: []
      }
      subscriber_activity: {
        Row: {
          ac_status: string
          completed_at: string | null
          created_at: string
          email_hint: string
          id: string
          puzzle_number: number | null
          seed_status: string
          seeded_at: string | null
          source: string
        }
        ComputedFields: never
        Insert: {
          ac_status: string
          completed_at?: string | null
          created_at?: string
          email_hint: string
          id?: string
          puzzle_number?: number | null
          seed_status: string
          seeded_at?: string | null
          source: string
        }
        Update: {
          ac_status?: string
          completed_at?: string | null
          created_at?: string
          email_hint?: string
          id?: string
          puzzle_number?: number | null
          seed_status?: string
          seeded_at?: string | null
          source?: string
        }
        Relationships: []
      }
      suppressed_emails: {
        Row: {
          created_at: string
          email: string
          id: string
          metadata: Json | null
          reason: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email: string
          id?: string
          metadata?: Json | null
          reason: string
        }
        Update: {
          created_at?: string
          email?: string
          id?: string
          metadata?: Json | null
          reason?: string
        }
        Relationships: []
      }
      write_limits: {
        Row: {
          bucket: string
          count: number
          created_at: string
          day: string
          key: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          bucket: string
          count?: number
          created_at?: string
          day: string
          key: string
          updated_at?: string
        }
        Update: {
          bucket?: string
          count?: number
          created_at?: string
          day?: string
          key?: string
          updated_at?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      admin_attribution: {
        Args: { p_from: string; p_to: string }
        Returns: {
          kind: string
          source: string
          visitors: number
        }[]
      }
      admin_backup_status: { Args: Record<PropertyKey, never>; Returns: Json }
      admin_classic: {
        Args: { p_from: string; p_to: string }
        Returns: {
          avg_correct_claims: number
          avg_players: number
          avg_wrong_claims: number
          games_completed: number
          median_seconds: number
          multiplayer_games: number
          solo_games: number
        }[]
      }
      admin_classic_timing: {
        Args: { p_from: string; p_to: string }
        Returns: {
          browser: string
          in_app_instagram: boolean
          kind: string
          p50_dropped: number
          p50_ms: number
          p95_dropped: number
          p95_ms: number
          role: string
          samples: number
          surface: string
        }[]
      }
      admin_contact_totals: { Args: Record<PropertyKey, never>; Returns: Json }
      admin_difficulty: {
        Args: { p_from: string; p_to: string }
        Returns: {
          avg_misses: number
          failed: number
          round: number
          solve_rate: number
          solved: number
        }[]
      }
      admin_easter_eggs: {
        Args: Record<PropertyKey, never>
        Returns: {
          found: number
        }[]
      }
      admin_export_contacts: {
        Args: Record<PropertyKey, never>
        Returns: {
          daily_reminders: boolean
          email: string
          first_seen: string
          has_account: boolean
          source: string
          synced_to_ac: boolean
        }[]
      }
      admin_export_subscribers: {
        Args: Record<PropertyKey, never>
        Returns: {
          created_at: string
          email: string
          source: string
          synced_to_ac: boolean
        }[]
      }
      admin_funnel: {
        Args: { p_from: string; p_to: string }
        Returns: {
          ready_viewed: number
          run_abandoned: number
          run_finished: number
          run_started: number
          shared: number
          subscribed: number
        }[]
      }
      admin_game_modes: {
        Args: { p_from: string; p_to: string }
        Returns: {
          avg_correct_claims: number
          avg_players: number
          avg_wrong_claims: number
          games_completed: number
          median_seconds: number
          mode: string
        }[]
      }
      admin_headline: {
        Args: { p_from: string; p_to: string }
        Returns: {
          d7_eligible: number
          d7_pct: number
          dau_avg: number
          dau_today: number
          returning_eligible: number
          returning_pct: number
          runs_finished: number
          share_rate: number
          shares: number
          subscribers: number
          total_players: number
        }[]
      }
      admin_hidden_visitors: {
        Args: Record<PropertyKey, never>
        Returns: {
          visitor_id: string
        }[]
      }
      admin_howto: {
        Args: { p_from: string; p_to: string }
        Returns: {
          finished: number
          opened: number
          skip_count: number
          skip_slide: number
          skipped: number
        }[]
      }
      admin_next_day_return: {
        Args: Record<PropertyKey, never>
        Returns: {
          base_puzzle: number
          email_base: number
          email_pct: number
          email_returned: number
          next_puzzle: number
          visitor_base: number
          visitor_pct: number
          visitor_returned: number
        }[]
      }
      admin_overview: {
        Args: { p_hide_admin?: boolean; p_visitor_id?: string }
        Returns: Json
      }
      admin_preorder: {
        Args: { p_from: string; p_to: string }
        Returns: {
          clicks: number
          views: number
        }[]
      }
      admin_rejections: {
        Args: { p_from: string; p_to: string }
        Returns: {
          reason: string
          rejections: number
          visitors: number
        }[]
      }
      admin_retention_split: {
        Args: Record<PropertyKey, never>
        Returns: {
          d1_base: number
          d1_returned: number
          d30_base: number
          d30_returned: number
          d7_base: number
          d7_returned: number
          players: number
          segment: string
        }[]
      }
      admin_rulebook: {
        Args: { p_from: string; p_to: string }
        Returns: {
          qr_scans: number
          views: number
        }[]
      }
      admin_set_board_hidden: {
        Args: { p_hidden: boolean; p_row_key: string }
        Returns: boolean
      }
      admin_signin_funnel: {
        Args: { p_days?: number }
        Returns: {
          event: string
          total: number
          visitors: number
        }[]
      }
      admin_subscriber_activity: {
        Args: { p_from: string; p_to: string }
        Returns: {
          ac_status: string
          completed_at: string | null
          created_at: string
          email_hint: string
          id: string
          puzzle_number: number | null
          seed_status: string
          seeded_at: string | null
          source: string
        }[]
        SetofOptions: {
          from: "*"
          to: "subscriber_activity"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      admin_subscribers: {
        Args: Record<PropertyKey, never>
        Returns: {
          source: string
          synced: number
          total: number
        }[]
      }
      admin_tag_browser: {
        Args: { p_hide?: boolean; p_visitor_id: string }
        Returns: boolean
      }
      admin_trend: {
        Args: { p_from: string; p_to: string }
        Returns: {
          day: string
          results_saved: number
          runs_finished: number
          runs_started: number
        }[]
      }
      board_is_me: {
        Args: { p_identity: string; p_visitor_id: string }
        Returns: boolean
      }
      board_level_rank: { Args: { p_level: string }; Returns: number }
      board_name_for: {
        Args: { p_user_id: string; p_visitor_id: string }
        Returns: string
      }
      board_row_key: { Args: { p_identity: string }; Returns: string }
      board_rows: {
        Args: { p_from: number; p_to: number }
        Returns: {
          game_points: number
          identity: string
          peek_used: boolean
          puzzle_number: number
          rounds_solved: number
          server_ms: number
          study_level: string
          total_misses: number
          user_id: string
          visitor_id: string
        }[]
      }
      board_study_ms: { Args: { p_level: string }; Returns: number }
      caller_visitor: { Args: { p_visitor_id: string }; Returns: string }
      can_preview_umbrella: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      classic_ranked_seats: { Args: { p_seats: Json }; Returns: Json }
      classic_result_reject_reason: {
        Args: {
          p_correct_claims: number
          p_ended_at: string
          p_is_solo: boolean
          p_player_count: number
          p_rounds_played: number
          p_seats: Json
          p_started_at: string
          p_wrong_claims: number
        }
        Returns: string
      }
      classic_score_reject_reason: {
        Args: {
          p_correct_claims: number
          p_end_reason: string
          p_expected_count: number
          p_rounds_played: number
          p_seats: Json
          p_wrong_claims: number
        }
        Returns: string
      }
      create_daily_group: {
        Args: { p_display_name: string; p_name: string; p_visitor_id: string }
        Returns: {
          code: string
          group_id: string
          name: string
        }[]
      }
      create_room:
        | {
            Args: { p_code: string; p_visitor_id: string }
            Returns: {
              id: string
              is_host: boolean
              room_code: string
              status: string
            }[]
          }
        | {
            Args: { p_visitor_id: string }
            Returns: {
              host_key: string
              id: string
              is_host: boolean
              room_code: string
              status: string
            }[]
          }
      daily_puzzle_date: { Args: { p_puzzle_number: number }; Returns: string }
      daily_result_reject_reason: {
        Args: {
          p_elapsed_ms: number
          p_puzzle_date: string
          p_puzzle_number: number
          p_round_events: Json
          p_rounds_solved: number
          p_today?: string
          p_total_misses: number
        }
        Returns: string
      }
      daily_rows_for: {
        Args: { p_visitor_id: string }
        Returns: {
          elapsed_ms: number
          puzzle_number: number
          rounds_solved: number
          total_misses: number
        }[]
      }
      daily_season_start: { Args: { p_puzzle_number: number }; Returns: string }
      daily_ticket_reject_reason: {
        Args: {
          p_elapsed_ms: number
          p_puzzle_number: number
          p_rounds_solved: number
          p_run_id: string
          p_visitor: string
        }
        Returns: string
      }
      daily_ticket_required: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      delete_account_data: {
        Args: { p_email: string; p_user_id: string }
        Returns: number
      }
      display_name_allowed: { Args: { p_name: string }; Returns: boolean }
      gen_daily_group_code: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      get_alltime_board: {
        Args: { p_puzzle_number: number; p_visitor_id: string }
        Returns: {
          days_played: number
          display_name: string
          is_me: boolean
          points: number
          rank_position: number
          row_key: string
          total_ranked: number
        }[]
      }
      get_archive_replays: {
        Args: Record<PropertyKey, never>
        Returns: {
          peek_round: number
          played_at: string
          puzzle_number: number
          round_events: Json
          rounds_solved: number
          total_misses: number
        }[]
      }
      get_daily_board: {
        Args: { p_puzzle_number: number; p_visitor_id: string }
        Returns: {
          display_name: string
          is_me: boolean
          peek_used: boolean
          rank_position: number
          rounds_solved: number
          row_key: string
          server_ms: number
          study_level: string
          total_misses: number
          total_ranked: number
        }[]
      }
      get_daily_event_counts: {
        Args: { p_days?: number }
        Returns: {
          day: string
          event: string
          events: number
          visitors: number
        }[]
      }
      get_daily_percentile: {
        Args: { p_puzzle_number: number; p_visitor_id: string }
        Returns: number
      }
      get_daily_results: {
        Args: { p_visitor_id: string }
        Returns: {
          created_at: string
          elapsed_ms: number
          peek_used: boolean
          puzzle_date: string
          puzzle_number: number
          round_events: Json
          rounds_solved: number
          study_level: string
          total_misses: number
        }[]
      }
      get_daily_stats: {
        Args: { p_visitor_id: string }
        Returns: {
          avg_misses: number
          best_streak: number
          clean_runs: number
          total_played: number
        }[]
      }
      get_first_attempt: {
        Args: { p_puzzle_number: number; p_visitor_id: string }
        Returns: {
          created_at: string
          elapsed_ms: number
          is_mine: boolean
          peek_round: number
          peek_used: boolean
          puzzle_date: string
          puzzle_number: number
          round_events: Json
          rounds_solved: number
          study_level: string
          total_misses: number
        }[]
      }
      get_group_season: {
        Args: {
          p_group_id: string
          p_puzzle_number: number
          p_visitor_id: string
        }
        Returns: {
          display_name: string
          is_me: boolean
          points: number
          puzzles_played: number
          rank_position: number
          season_start: string
          visitor_id: string
        }[]
      }
      get_group_today: {
        Args: {
          p_group_id: string
          p_puzzle_number: number
          p_visitor_id: string
        }
        Returns: {
          display_name: string
          is_me: boolean
          not_played: boolean
          peek_used: boolean
          rank_position: number
          rounds_solved: number
          total_misses: number
          visitor_id: string
        }[]
      }
      get_my_display_name: { Args: { p_seed?: string }; Returns: string }
      get_my_groups: {
        Args: { p_puzzle_number?: number; p_visitor_id: string }
        Returns: {
          code: string
          group_id: string
          member_count: number
          my_points: number
          my_position: number
          name: string
          puzzle_number: number
        }[]
      }
      get_player_match_stats: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      get_reminder_status: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      get_room_by_code: {
        Args: { p_code: string; p_visitor_id: string }
        Returns: {
          host_key: string
          id: string
          is_host: boolean
          room_code: string
          status: string
        }[]
      }
      get_streak: {
        Args: { p_current_puzzle_number: number; p_visitor_id: string }
        Returns: {
          current_streak: number
          longest_streak: number
        }[]
      }
      get_weekly_board: {
        Args: { p_puzzle_number: number; p_visitor_id: string }
        Returns: {
          days_played: number
          display_name: string
          is_me: boolean
          points: number
          rank_position: number
          row_key: string
          total_ranked: number
          week_start: string
        }[]
      }
      get_whoop_points: {
        Args: { p_puzzle_date?: string; p_visitor_id: string }
        Returns: {
          badges: Json
          days_away: number
          decay_applied: number
          games_played: number
          highest_tier_ever: string
          next_tier_threshold: number
          peak_total: number
          points_to_next_tier: number
          tier: string
          today_points: number
          total: number
          total_before_today: number
        }[]
      }
      get_whoop_points_population: {
        Args: Record<PropertyKey, never>
        Returns: {
          active_total: number
          players: number
          tier: string
        }[]
      }
      is_admin: { Args: Record<PropertyKey, never>; Returns: boolean }
      join_daily_group: {
        Args: { p_code: string; p_display_name: string; p_visitor_id: string }
        Returns: {
          group_id: string
          name: string
        }[]
      }
      join_room_session:
        | {
            Args: {
              p_player_key: string
              p_room_id: string
              p_visitor_id: string
            }
            Returns: {
              game_id: string
              seat: number
            }[]
          }
        | {
            Args: {
              p_player_key: string
              p_room_id: string
              p_sign_pubkey: string
              p_visitor_id: string
            }
            Returns: {
              game_id: string
              pub_id: string
              seat: number
            }[]
          }
        | {
            Args: {
              p_display_name: string
              p_player_key: string
              p_room_id: string
              p_sign_pubkey: string
              p_visitor_id: string
            }
            Returns: {
              display_name: string
              game_id: string
              pub_id: string
              seat: number
            }[]
          }
      leave_daily_group: {
        Args: { p_group_id: string; p_visitor_id: string }
        Returns: boolean
      }
      legacy_email_for: { Args: { p_visitor_id: string }; Returns: string }
      link_device_and_merge: {
        Args: { p_visitor_id: string }
        Returns: {
          first_signin: boolean
          games: number
          reminder_answered: boolean
          was_subscriber: boolean
        }[]
      }
      log_analytics_events: {
        Args: { p_events: Json; p_visitor_id: string }
        Returns: number
      }
      log_classic_timing: { Args: { p_samples: Json }; Returns: number }
      log_daily_events: {
        Args: { p_events: Json; p_visitor_id: string }
        Returns: number
      }
      normalized_display_name: { Args: { p_name: string }; Returns: string }
      public_daily_player_count: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      public_preorder_proof: {
        Args: Record<PropertyKey, never>
        Returns: {
          dailies: number
          games: number
          players: number
        }[]
      }
      register_room_seats: {
        Args: {
          p_game_id: string
          p_host_visitor_id: string
          p_room_id: string
          p_seats: Json
        }
        Returns: boolean
      }
      register_room_seats_by_pid: {
        Args: {
          p_game_id: string
          p_host_visitor_id: string
          p_room_id: string
          p_seats: Json
        }
        Returns: boolean
      }
      request_ip: { Args: Record<PropertyKey, never>; Returns: string }
      resolve_display_name: { Args: { p_candidate: string }; Returns: string }
      rl_hit: {
        Args: { p_bucket: string; p_key: string; p_max: number }
        Returns: boolean
      }
      room_member_names: {
        Args: { p_player_key: string; p_room_id: string; p_visitor_id: string }
        Returns: {
          display_name: string
          is_host: boolean
          pub_id: string
        }[]
      }
      room_seat_keys: {
        Args: {
          p_game_id: string
          p_host_visitor_id: string
          p_room_id: string
        }
        Returns: {
          player_key: string
          seat: number
        }[]
      }
      room_sign_keys: {
        Args: { p_player_key: string; p_room_id: string; p_visitor_id: string }
        Returns: {
          pub_id: string
          role: string
          seat: number
          sign_pubkey: string
        }[]
      }
      save_archive_replay: {
        Args: {
          p_peek_round: number
          p_played_at: string
          p_puzzle_number: number
          p_round_events: Json
          p_rounds_solved: number
          p_total_misses: number
        }
        Returns: boolean
      }
      save_classic_game: {
        Args: {
          p_app_version: string
          p_correct_claims: number
          p_end_reason: string
          p_game_id: string
          p_player_key: string
          p_room_id: string
          p_rounds_played: number
          p_seats: Json
          p_visitor_id: string
          p_wrong_claims: number
        }
        Returns: boolean
      }
      save_classic_result: {
        Args: {
          p_app_version: string
          p_correct_claims: number
          p_ended_at: string
          p_game_id: string
          p_host_visitor_id: string
          p_is_solo: boolean
          p_player_count: number
          p_room_code: string
          p_rounds_played: number
          p_seats: Json
          p_started_at: string
          p_wrong_claims: number
        }
        Returns: boolean
      }
      save_daily_result: {
        Args: {
          p_elapsed_ms: number
          p_peek_used: boolean
          p_puzzle_date: string
          p_puzzle_number: number
          p_round_events: Json
          p_rounds_solved: number
          p_run_id?: string
          p_study_level?: string
          p_total_misses: number
          p_visitor_id: string
        }
        Returns: boolean
      }
      save_solo_game: {
        Args: {
          p_app_version: string
          p_correct_claims: number
          p_end_reason: string
          p_game_id: string
          p_rounds_played: number
          p_seats: Json
          p_wrong_claims: number
        }
        Returns: boolean
      }
      save_solo_player_stats: {
        Args: {
          p_correct: number
          p_game_id: string
          p_victory_ms: number
          p_wrong: number
        }
        Returns: boolean
      }
      session_email: { Args: Record<PropertyKey, never>; Returns: string }
      set_board_name: {
        Args: { p_display_name: string; p_visitor_id: string }
        Returns: string
      }
      set_my_display_name: { Args: { p_display_name: string }; Returns: string }
      set_reminder_consent: {
        Args: { p_consented: boolean; p_source?: string }
        Returns: boolean
      }
      start_daily_run: {
        Args: { p_puzzle_number: number; p_visitor_id: string }
        Returns: string
      }
      start_solo_game: {
        Args: { p_visitor_id: string }
        Returns: {
          id: string
          started_at: string
        }[]
      }
      subscribe_daily:
        | { Args: { p_email: string; p_visitor_id?: string }; Returns: boolean }
        | {
            Args: { p_email: string; p_source: string; p_visitor_id: string }
            Returns: boolean
          }
      table_member: {
        Args: { p_player_key: string; p_room_id: string; p_visitor_id: string }
        Returns: {
          display_name: string
          is_host: boolean
          pub_id: string
          room_code: string
        }[]
      }
      unlink_device: { Args: { p_visitor_id: string }; Returns: boolean }
      whoop_points_active_identities: {
        Args: { p_as_of?: string }
        Returns: {
          identity: string
        }[]
      }
      whoop_points_all: {
        Args: { p_as_of?: string }
        Returns: {
          games_played: number
          highest_tier_ever: string
          identity: string
          last_played: string
          peak_total: number
          tier: string
          total: number
        }[]
      }
      whoop_points_apply_decay: {
        Args: { p_days: number; p_total: number }
        Returns: number
      }
      whoop_points_config: { Args: Record<PropertyKey, never>; Returns: Json }
      whoop_points_first_try: {
        Args: {
          p_round_events: Json
          p_rounds_solved: number
          p_total_misses: number
        }
        Returns: number
      }
      whoop_points_for: {
        Args: { p_as_of?: string; p_identity: string }
        Returns: {
          badges: Json
          days_away: number
          decay_applied: number
          fallback_rows: number
          games_played: number
          highest_tier_ever: string
          identity: string
          last_played: string
          peak_total: number
          tier: string
          today_points: number
          total: number
          total_before_today: number
        }[]
      }
      whoop_points_game: {
        Args: {
          p_peek_used: boolean
          p_round_events: Json
          p_rounds_solved: number
          p_total_misses: number
        }
        Returns: number
      }
      whoop_points_rows: {
        Args: Record<PropertyKey, never>
        Returns: {
          game_points: number
          identity: string
          puzzle_date: string
          puzzle_number: number
          used_fallback: boolean
        }[]
      }
      whoop_points_study_bonus: {
        Args: { p_rounds_solved: number; p_study_level: string }
        Returns: number
      }
      whoop_points_table: {
        Args: { p_as_of?: string }
        Returns: {
          badges: Json
          days_away: number
          decay_applied: number
          fallback_rows: number
          games_played: number
          highest_tier_ever: string
          identity: string
          last_played: string
          peak_total: number
          tier: string
          today_points: number
          total: number
          total_before_today: number
        }[]
      }
      whoop_points_tier: { Args: { p_total: number }; Returns: string }
      whoop_points_tier_floor: { Args: { p_tier: string }; Returns: number }
      whoop_score_table: {
        Args: { p_as_of?: string; p_offset?: number }
        Returns: {
          consistency_rate: number
          games_counted: number
          identity: string
          no_peek_rate: number
          score: number
          zero_mistake_rate: number
        }[]
      }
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
