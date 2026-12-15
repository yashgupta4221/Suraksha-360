export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export interface Database {
  public: {
    Tables: {
      profiles: {
        Row: {
          id: string;
          full_name: string | null;
          phone: string | null;
          avatar_url: string | null;
          city: string | null;
          bio: string | null;
          role: "user" | "authority";
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id: string;
          full_name?: string | null;
          phone?: string | null;
          avatar_url?: string | null;
          city?: string | null;
          bio?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          full_name?: string | null;
          phone?: string | null;
          avatar_url?: string | null;
          city?: string | null;
          bio?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      emergency_contacts: {
        Row: {
          id: string;
          user_id: string;
          name: string;
          relation: string;
          phone: string;
          email: string | null;
          is_primary: boolean;
          notify_sms: boolean;
          notify_call: boolean;
          created_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          name: string;
          relation: string;
          phone: string;
          email?: string | null;
          is_primary?: boolean;
          notify_sms?: boolean;
          notify_call?: boolean;
          created_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          name?: string;
          relation?: string;
          phone?: string;
          email?: string | null;
          is_primary?: boolean;
          notify_sms?: boolean;
          notify_call?: boolean;
          created_at?: string;
        };
        Relationships: [];
      };
      user_settings: {
        Row: {
          user_id: string;
          theme: string;
          push_notifications: boolean;
          email_notifications: boolean;
          sos_gesture_enabled: boolean;
          silent_mode: boolean;
          anomaly_sensitivity: number;
          location_sharing: boolean;
          updated_at: string;
        };
        Insert: {
          user_id: string;
          theme?: string;
          push_notifications?: boolean;
          email_notifications?: boolean;
          sos_gesture_enabled?: boolean;
          silent_mode?: boolean;
          anomaly_sensitivity?: number;
          location_sharing?: boolean;
          updated_at?: string;
        };
        Update: {
          user_id?: string;
          theme?: string;
          push_notifications?: boolean;
          email_notifications?: boolean;
          sos_gesture_enabled?: boolean;
          silent_mode?: boolean;
          anomaly_sensitivity?: number;
          location_sharing?: boolean;
          updated_at?: string;
        };
        Relationships: [];
      };
      journeys: {
        Row: {
          id: string;
          user_id: string;
          destination: string;
          mode: string;
          distance_text: string | null;
          safety_score: number | null;
          was_escalated: boolean;
          completed_at: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          destination: string;
          mode: string;
          distance_text?: string | null;
          safety_score?: number | null;
          was_escalated?: boolean;
          completed_at?: string;
          created_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          destination?: string;
          mode?: string;
          distance_text?: string | null;
          safety_score?: number | null;
          was_escalated?: boolean;
          completed_at?: string;
          created_at?: string;
        };
        Relationships: [];
      };
      journey_emergency_events: {
        Row: {
          id: string;
          journey_id: string;
          type: string;
          occurred_at: string;
          detail: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          journey_id: string;
          type: string;
          occurred_at: string;
          detail?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          journey_id?: string;
          type?: string;
          occurred_at?: string;
          detail?: string | null;
          created_at?: string;
        };
        Relationships: [];
      };
      sos_alerts: {
        Row: {
          id: string;
          user_id: string;
          area_label: string;
          lat: number;
          lng: number;
          risk_score: number;
          status: "new" | "acknowledged" | "resolved";
          handled_by: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          area_label: string;
          lat: number;
          lng: number;
          risk_score: number;
          status?: "new" | "acknowledged" | "resolved";
          handled_by?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          area_label?: string;
          lat?: number;
          lng?: number;
          risk_score?: number;
          status?: "new" | "acknowledged" | "resolved";
          handled_by?: string | null;
          created_at?: string;
        };
        Relationships: [];
      };
      cctv_alerts: {
        Row: {
          id: string;
          camera_id: string;
          type: "fall" | "fight";
          track_ids: number[];
          occurred_at: string;
          status: "new" | "acknowledged" | "resolved";
          handled_by: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          camera_id: string;
          type: "fall" | "fight";
          track_ids?: number[];
          occurred_at?: string;
          status?: "new" | "acknowledged" | "resolved";
          handled_by?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          camera_id?: string;
          type?: "fall" | "fight";
          track_ids?: number[];
          occurred_at?: string;
          status?: "new" | "acknowledged" | "resolved";
          handled_by?: string | null;
          created_at?: string;
        };
        Relationships: [];
      };
      community_reports: {
        Row: {
          id: string;
          user_id: string;
          category: string;
          title: string;
          description: string;
          lat: number;
          lng: number;
          image_data_url: string | null;
          trust: "unverified" | "verified" | "flagged";
          created_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          category: string;
          title: string;
          description: string;
          lat: number;
          lng: number;
          image_data_url?: string | null;
          trust?: "unverified" | "verified" | "flagged";
          created_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          category?: string;
          title?: string;
          description?: string;
          lat?: number;
          lng?: number;
          image_data_url?: string | null;
          trust?: "unverified" | "verified" | "flagged";
          created_at?: string;
        };
        Relationships: [];
      };
    };
    Views: Record<string, never>;
    Functions: Record<string, never>;
    Enums: Record<string, never>;
    CompositeTypes: Record<string, never>;
  };
}

export type Profile = Database["public"]["Tables"]["profiles"]["Row"];
export type EmergencyContact = Database["public"]["Tables"]["emergency_contacts"]["Row"];
export type UserSettings = Database["public"]["Tables"]["user_settings"]["Row"];
export type JourneyRow = Database["public"]["Tables"]["journeys"]["Row"];
export type JourneyEmergencyEventRow = Database["public"]["Tables"]["journey_emergency_events"]["Row"];
export type SosAlertRow = Database["public"]["Tables"]["sos_alerts"]["Row"];
export type CctvAlertRow = Database["public"]["Tables"]["cctv_alerts"]["Row"];
export type CommunityReportRow = Database["public"]["Tables"]["community_reports"]["Row"];
