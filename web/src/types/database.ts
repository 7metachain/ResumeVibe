/**
 * Supabase Database type definitions.
 *
 * MAINTENANCE:
 * - Keep in sync with supabase/migrations/*.sql
 * - In production, regenerate with: `npx supabase gen types typescript --project-id <ref> > src/types/database.ts`
 * - For now (MVP), maintained manually for clarity.
 */

export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

// ─── Enums ─────────────────────────────────────────────────────

export type AtomDimension =
  | 'business'
  | 'goal'
  | 'data_tool'
  | 'method'
  | 'collab'
  | 'outcome'
  | 'reflection';

export type JobSource = 'boss' | 'manual';
export type JobStatus = 'active' | 'expired' | 'removed';

export type ApplicationStatus =
  | 'draft'
  | 'applied'
  | 'viewed'
  | 'chatting'
  | 'interview_1'
  | 'interview_2'
  | 'interview_final'
  | 'offer'
  | 'rejected'
  | 'ghosted';

export type ScraperAccountStatus = 'active' | 'cooldown' | 'banned';

// ─── Domain types (re-exported from JSONB columns for convenience) ─────

export interface ResumeContent {
  headline: string;
  sections: ResumeSection[];
  evidence_map: Record<string, string[]>; // bullet_id -> atom_ids
  selected_project_ids: string[];
  match_analysis?: {
    coverage_score: number;
    weak_points: string[];
  };
}

export interface ResumeSection {
  type: 'experience' | 'project' | 'skill' | 'education';
  ref_id: string;
  title?: string;
  bullets: ResumeBullet[];
}

export interface ResumeBullet {
  id: string;
  text: string;
  evidence_atom_ids: string[];
}

export interface JdParsed {
  role: string;
  level: 'junior' | 'mid' | 'senior' | 'lead';
  must_skills: string[];
  nice_skills: string[];
  responsibilities: string[];
  dimension_weights: Record<AtomDimension, number>;
  red_flags?: string[];
}

export interface StatusHistoryEntry {
  status: ApplicationStatus;
  at: string; // ISO timestamp
  note?: string;
}

// ─── Database schema ──────────────────────────────────────────

export interface Database {
  public: {
    Tables: {
      profiles: {
        Row: {
          user_id: string;
          email: string;
          login_username: string | null;
          name: string | null;
          headline: string | null;
          phone: string | null;
          links: Json | null;
          basics_jsonb: Json | null;
          created_at: string;
          updated_at: string;
        };
        Insert: Omit<Database['public']['Tables']['profiles']['Row'], 'created_at' | 'updated_at'> & {
          created_at?: string;
          updated_at?: string;
        };
        Update: Partial<Database['public']['Tables']['profiles']['Insert']>;
        Relationships: [];
      };
      experiences: {
        Row: {
          id: string;
          user_id: string;
          title: string;
          company: string;
          start_date: string | null;
          end_date: string | null;
          bullets: Json;
          tags: string[];
          display_order: number;
        };
        Insert: Omit<Database['public']['Tables']['experiences']['Row'], 'id' | 'display_order'> & {
          id?: string;
          display_order?: number;
        };
        Update: Partial<Database['public']['Tables']['experiences']['Insert']>;
        Relationships: [];
      };
      projects: {
        Row: {
          id: string;
          user_id: string;
          title: string;
          summary: string | null;
          role: string | null;
          tech: string[];
          links: Json;
          media: Json;
          tags: string[];
          display_order: number;
        };
        Insert: Omit<Database['public']['Tables']['projects']['Row'], 'id' | 'display_order'> & {
          id?: string;
          display_order?: number;
        };
        Update: Partial<Database['public']['Tables']['projects']['Insert']>;
        Relationships: [];
      };
      project_atoms: {
        Row: {
          id: string;
          project_id: string;
          dimension: AtomDimension;
          raw_text: string;
          metric: Json | null;
          source_confidence: number;
          created_at: string;
        };
        Insert: Omit<Database['public']['Tables']['project_atoms']['Row'], 'id' | 'created_at' | 'source_confidence'> & {
          id?: string;
          created_at?: string;
          source_confidence?: number;
        };
        Update: Partial<Database['public']['Tables']['project_atoms']['Insert']>;
        Relationships: [];
      };
      intents: {
        Row: {
          user_id: string;
          target_roles: string[];
          target_cities: string[];
          salary_min: number | null;
          salary_max: number | null;
          cross_tolerance: 'low' | 'medium' | 'high';
          exclude_companies: string[];
          notes: string | null;
          updated_at: string;
          recommendations_onboarding_completed_at: string | null;
        };
        Insert: Omit<Database['public']['Tables']['intents']['Row'], 'recommendations_onboarding_completed_at'> & {
          recommendations_onboarding_completed_at?: string | null;
        };
        Update: Partial<Database['public']['Tables']['intents']['Insert']>;
        Relationships: [];
      };
      home_planner_entries: {
        Row: {
          id: string;
          user_id: string;
          entry_date: string;
          kind: 'todo' | 'company_status';
          title: string;
          body: string | null;
          display_company: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          entry_date: string;
          kind: 'todo' | 'company_status';
          title: string;
          body?: string | null;
          display_company?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: Partial<Database['public']['Tables']['home_planner_entries']['Insert']>;
        Relationships: [];
      };
      jobs: {
        Row: {
          id: string;
          source: JobSource;
          source_id: string;
          source_url: string;
          title: string;
          company: string;
          city: string | null;
          district: string | null;
          salary_text: string | null;
          salary_min: number | null;
          salary_max: number | null;
          exp_text: string | null;
          degree_text: string | null;
          tags: string[];
          jd_text: string | null;
          jd_parsed_jsonb: JdParsed | null;
          boss_jsonb: Json | null;
          scraped_at: string;
          last_seen_at: string;
          status: JobStatus;
        };
        Insert: Omit<Database['public']['Tables']['jobs']['Row'], 'id' | 'scraped_at' | 'last_seen_at' | 'status'> & {
          id?: string;
          scraped_at?: string;
          last_seen_at?: string;
          status?: JobStatus;
        };
        Update: Partial<Database['public']['Tables']['jobs']['Insert']>;
        Relationships: [];
      };
      saved_apply_jobs: {
        Row: {
          id: string;
          user_id: string;
          job_id: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          job_id: string;
          created_at?: string;
        };
        Update: Partial<{
          user_id: string;
          job_id: string;
          created_at?: string;
        }>;
        Relationships: [
          {
            foreignKeyName: 'saved_apply_jobs_job_id_fkey';
            columns: ['job_id'];
            isOneToOne: false;
            referencedRelation: 'jobs';
            referencedColumns: ['id'];
          },
        ];
      };
      resume_job_links: {
        Row: {
          id: string;
          resume_id: string;
          job_id: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          resume_id: string;
          job_id: string;
          created_at?: string;
        };
        Update: Partial<{
          resume_id: string;
          job_id: string;
          created_at?: string;
        }>;
        Relationships: [
          {
            foreignKeyName: 'resume_job_links_job_id_fkey';
            columns: ['job_id'];
            isOneToOne: false;
            referencedRelation: 'jobs';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'resume_job_links_resume_id_fkey';
            columns: ['resume_id'];
            isOneToOne: false;
            referencedRelation: 'resumes';
            referencedColumns: ['id'];
          },
        ];
      };
      resume_jd_groups: {
        Row: {
          id: string;
          user_id: string;
          display_company: string;
          company_key: string;
          strategy: 'mother_cluster' | 'independent_each';
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          display_company: string;
          company_key: string;
          strategy?: 'mother_cluster' | 'independent_each';
          created_at?: string;
          updated_at?: string;
        };
        Update: Partial<Database['public']['Tables']['resume_jd_groups']['Insert']>;
        Relationships: [];
      };
      resume_jd_group_jobs: {
        Row: {
          group_id: string;
          job_id: string;
        };
        Insert: {
          group_id: string;
          job_id: string;
        };
        Update: Partial<Database['public']['Tables']['resume_jd_group_jobs']['Insert']>;
        Relationships: [
          {
            foreignKeyName: 'resume_jd_group_jobs_group_id_fkey';
            columns: ['group_id'];
            isOneToOne: false;
            referencedRelation: 'resume_jd_groups';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'resume_jd_group_jobs_job_id_fkey';
            columns: ['job_id'];
            isOneToOne: false;
            referencedRelation: 'jobs';
            referencedColumns: ['id'];
          },
        ];
      };
      resumes: {
        Row: {
          id: string;
          user_id: string;
          job_id: string | null;
          jd_group_id: string | null;
          generation_kind: 'full' | 'mother' | 'derived';
          parent_resume_id: string | null;
          jd_snapshot_jsonb: JdParsed | null;
          content_jsonb: ResumeContent;
          evidence_map: Json;
          user_overrides: Json;
          version: number;
          prompt_version: string | null;
          created_at: string;
        };
        Insert: Omit<Database['public']['Tables']['resumes']['Row'], 'id' | 'created_at' | 'version'> & {
          id?: string;
          created_at?: string;
          version?: number;
        };
        Update: Partial<Database['public']['Tables']['resumes']['Insert']>;
        Relationships: [
          {
            foreignKeyName: 'resumes_job_id_fkey';
            columns: ['job_id'];
            isOneToOne: false;
            referencedRelation: 'jobs';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'resumes_jd_group_id_fkey';
            columns: ['jd_group_id'];
            isOneToOne: false;
            referencedRelation: 'resume_jd_groups';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'resumes_parent_resume_id_fkey';
            columns: ['parent_resume_id'];
            isOneToOne: false;
            referencedRelation: 'resumes';
            referencedColumns: ['id'];
          },
        ];
      };
      portfolios: {
        Row: {
          id: string;
          user_id: string;
          resume_id: string | null;
          slug: string;
          theme: string;
          headline: string | null;
          selected_project_ids: string[];
          view_count: number;
          password_hash: string | null;
          expires_at: string | null;
          published_at: string;
        };
        Insert: Omit<Database['public']['Tables']['portfolios']['Row'], 'id' | 'view_count' | 'published_at'> & {
          id?: string;
          view_count?: number;
          published_at?: string;
        };
        Update: Partial<Database['public']['Tables']['portfolios']['Insert']>;
        Relationships: [
          {
            foreignKeyName: 'portfolios_resume_id_fkey';
            columns: ['resume_id'];
            isOneToOne: false;
            referencedRelation: 'resumes';
            referencedColumns: ['id'];
          },
        ];
      };
      applications: {
        Row: {
          id: string;
          user_id: string;
          resume_id: string | null;
          job_id: string | null;
          status: ApplicationStatus;
          applied_at: string | null;
          status_history: StatusHistoryEntry[];
          notes: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: Omit<Database['public']['Tables']['applications']['Row'], 'id' | 'created_at' | 'updated_at'> & {
          id?: string;
          created_at?: string;
          updated_at?: string;
        };
        Update: Partial<Database['public']['Tables']['applications']['Insert']>;
        Relationships: [
          {
            foreignKeyName: 'applications_job_id_fkey';
            columns: ['job_id'];
            isOneToOne: false;
            referencedRelation: 'jobs';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'applications_resume_id_fkey';
            columns: ['resume_id'];
            isOneToOne: false;
            referencedRelation: 'resumes';
            referencedColumns: ['id'];
          },
        ];
      };
      company_hunt_timelines: {
        Row: {
          id: string;
          user_id: string;
          display_company: string;
          company_key: string;
          notes: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          display_company: string;
          company_key: string;
          notes?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: Partial<Database['public']['Tables']['company_hunt_timelines']['Insert']>;
        Relationships: [];
      };
      company_hunt_events: {
        Row: {
          id: string;
          timeline_id: string;
          occurred_at: string;
          kind: string;
          title: string;
          body: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          timeline_id: string;
          occurred_at?: string;
          kind: string;
          title: string;
          body?: string | null;
          created_at?: string;
        };
        Update: Partial<Database['public']['Tables']['company_hunt_events']['Insert']>;
        Relationships: [
          {
            foreignKeyName: 'company_hunt_events_timeline_id_fkey';
            columns: ['timeline_id'];
            isOneToOne: false;
            referencedRelation: 'company_hunt_timelines';
            referencedColumns: ['id'];
          },
        ];
      };
      scraper_accounts: {
        Row: {
          id: string;
          label: string;
          cookie_jsonb: Json;
          last_used_at: string | null;
          cookie_refreshed_at: string | null;
          status: ScraperAccountStatus;
          daily_quota: number;
          used_today: number;
          notes: string | null;
        };
        Insert: Omit<Database['public']['Tables']['scraper_accounts']['Row'], 'id'> & { id?: string };
        Update: Partial<Database['public']['Tables']['scraper_accounts']['Insert']>;
        Relationships: [];
      };
      scraper_jobs: {
        Row: {
          id: string;
          keyword: string;
          city: string;
          last_run_at: string | null;
          next_run_at: string | null;
          total_scraped: number;
          enabled: boolean;
        };
        Insert: Omit<Database['public']['Tables']['scraper_jobs']['Row'], 'id'> & { id?: string };
        Update: Partial<Database['public']['Tables']['scraper_jobs']['Insert']>;
        Relationships: [];
      };
    };
    Views: Record<string, never>;
    Functions: Record<string, never>;
    Enums: {
      atom_dimension: AtomDimension;
      job_source: JobSource;
      job_status: JobStatus;
      application_status: ApplicationStatus;
      scraper_account_status: ScraperAccountStatus;
    };
  };
}
