type Table<Row, Insert, Update = Partial<Insert>> = {
  Row: Row;
  Insert: Insert;
  Update: Update;
  Relationships: [];
};

export type Database = {
  public: {
    Tables: {
      admins: Table<
        { user_id: string; gender: "female" | "male" | null; created_at: string },
        { user_id: string; gender?: "female" | "male" | null; created_at?: string }
      >;
      media_upload_log: Table<
        {
          id: string;
          user_id: string;
          resource_type: "image" | "video";
          created_at: string;
        },
        {
          id?: string;
          user_id: string;
          resource_type: "image" | "video";
          created_at?: string;
        }
      >;
      moderation_actions: Table<
        {
          id: string;
          admin_id: string;
          action: string;
          target_user_id: string | null;
          target_post_id: string | null;
          reason: string | null;
          created_at: string;
        },
        {
          id?: string;
          admin_id: string;
          action: string;
          target_user_id?: string | null;
          target_post_id?: string | null;
          reason?: string | null;
          created_at?: string;
        }
      >;
      post_reports: Table<
        { id: string; post_id: string; reporter_id: string; reason: string; created_at: string },
        { id?: string; post_id: string; reporter_id: string; reason: string; created_at?: string }
      >;
      posts: Table<
        {
          id: string;
          author_id: string;
          author_display_name: string;
          body: string;
          media_url: string | null;
          media_type: string | null;
          media_public_id: string | null;
          media_format: string | null;
          media_width: number | null;
          media_height: number | null;
          media_bytes: number | null;
          media_alt: string | null;
          topics: string[];
          created_at: string;
        },
        {
          id?: string;
          author_id: string;
          author_display_name?: string;
          body?: string;
          media_url?: string | null;
          media_type?: string | null;
          media_public_id?: string | null;
          media_format?: string | null;
          media_width?: number | null;
          media_height?: number | null;
          media_bytes?: number | null;
          media_alt?: string | null;
          topics?: string[];
          created_at?: string;
        }
      >;
      profiles: Table<
        {
          id: string;
          onboarding_gender: "female" | "male" | null;
          follower_confirmed: boolean;
          country_code: string | null;
          onboarding_completed_at: string | null;
          verification_status: "unsubmitted" | "pending" | "approved" | "rejected" | "banned";
          banned_at: string | null;
          ban_reason: string | null;
          banned_by: string | null;
        },
        {
          id: string;
          onboarding_gender?: "female" | "male" | null;
          follower_confirmed?: boolean;
          country_code?: string | null;
          onboarding_completed_at?: string | null;
          verification_status?: "unsubmitted" | "pending" | "approved" | "rejected" | "banned";
          banned_at?: string | null;
          ban_reason?: string | null;
          banned_by?: string | null;
        }
      >;
      social_profiles: Table<
        { user_id: string; display_name: string; avatar_url: string | null; updated_at: string },
        { user_id: string; display_name: string; avatar_url?: string | null; updated_at?: string }
      >;
      verification_requests: Table<
        {
          id: string;
          user_id: string;
          claimed_gender: string;
          code: string;
          photo_path: string | null;
          status: "draft" | "pending" | "approved" | "rejected" | "expired";
          reviewer_id: string | null;
          rejection_reason: "photo_unclear" | "paper_text_wrong" | "gender_mismatch" | "other" | null;
          created_at: string;
          submitted_at: string | null;
          reviewed_at: string | null;
          photo_deleted_at: string | null;
        },
        {
          id?: string;
          user_id: string;
          claimed_gender: string;
          code: string;
          photo_path?: string | null;
          status?: "draft" | "pending" | "approved" | "rejected" | "expired";
          reviewer_id?: string | null;
          rejection_reason?: "photo_unclear" | "paper_text_wrong" | "gender_mismatch" | "other" | null;
          created_at?: string;
          submitted_at?: string | null;
          reviewed_at?: string | null;
          photo_deleted_at?: string | null;
        }
      >;
    };
    Views: Record<string, never>;
    Functions: {
      ban_user: {
        Args: { p_admin_id: string; p_target_id: string; p_reason: string };
        Returns: undefined;
      };
      review_verification: {
        Args: {
          p_request_id: string;
          p_admin_id: string;
          p_decision: string;
          p_reason: string | null;
        };
        Returns: undefined;
      };
    };
    Enums: Record<string, never>;
    CompositeTypes: Record<string, never>;
  };
};
