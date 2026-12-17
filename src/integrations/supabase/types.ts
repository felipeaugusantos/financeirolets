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
    PostgrestVersion: "14.1"
  }
  public: {
    Tables: {
      accounts: {
        Row: {
          active: boolean
          created_at: string
          default_unit_id: string | null
          id: string
          initial_balance: number
          initial_balance_date: string | null
          name: string
          ofx_acctid: string | null
          ofx_bankid: string | null
          type: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          created_at?: string
          default_unit_id?: string | null
          id?: string
          initial_balance?: number
          initial_balance_date?: string | null
          name: string
          ofx_acctid?: string | null
          ofx_bankid?: string | null
          type?: string
          updated_at?: string
        }
        Update: {
          active?: boolean
          created_at?: string
          default_unit_id?: string | null
          id?: string
          initial_balance?: number
          initial_balance_date?: string | null
          name?: string
          ofx_acctid?: string | null
          ofx_bankid?: string | null
          type?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "accounts_default_unit_id_fkey"
            columns: ["default_unit_id"]
            isOneToOne: false
            referencedRelation: "units"
            referencedColumns: ["id"]
          },
        ]
      }
      attachments: {
        Row: {
          created_at: string
          file_name: string
          file_size: number | null
          file_type: string | null
          file_url: string
          id: string
          transaction_id: string
          uploaded_by: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          file_name: string
          file_size?: number | null
          file_type?: string | null
          file_url: string
          id?: string
          transaction_id: string
          uploaded_by?: string | null
        }
        Update: {
          created_at?: string
          file_name?: string
          file_size?: number | null
          file_type?: string | null
          file_url?: string
          id?: string
          transaction_id?: string
          uploaded_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "attachments_transaction_id_fkey"
            columns: ["transaction_id"]
            isOneToOne: false
            referencedRelation: "transactions"
            referencedColumns: ["id"]
          },
        ]
      }
      audit_logs: {
        Row: {
          action: string
          context: string | null
          created_at: string
          id: string
          new_data: Json | null
          old_data: Json | null
          record_id: string
          table_name: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          action: string
          context?: string | null
          created_at?: string
          id?: string
          new_data?: Json | null
          old_data?: Json | null
          record_id: string
          table_name: string
          user_id?: string | null
        }
        Update: {
          action?: string
          context?: string | null
          created_at?: string
          id?: string
          new_data?: Json | null
          old_data?: Json | null
          record_id?: string
          table_name?: string
          user_id?: string | null
        }
        Relationships: []
      }
      bank_api_sync_runs: {
        Row: {
          account_id: string | null
          created_at: string
          error: string | null
          http_status: number | null
          id: string
          kind: string
          origin: string
          period_from: string | null
          period_to: string | null
          requested_by: string | null
          return_code: string | null
          rows_inserted: number
          rows_received: number
          rows_skipped: number
        }
        ComputedFields: never
        Insert: {
          account_id?: string | null
          created_at?: string
          error?: string | null
          http_status?: number | null
          id?: string
          kind: string
          origin?: string
          period_from?: string | null
          period_to?: string | null
          requested_by?: string | null
          return_code?: string | null
          rows_inserted?: number
          rows_received?: number
          rows_skipped?: number
        }
        Update: {
          account_id?: string | null
          created_at?: string
          error?: string | null
          http_status?: number | null
          id?: string
          kind?: string
          origin?: string
          period_from?: string | null
          period_to?: string | null
          requested_by?: string | null
          return_code?: string | null
          rows_inserted?: number
          rows_received?: number
          rows_skipped?: number
        }
        Relationships: [
          {
            foreignKeyName: "bank_api_sync_runs_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "accounts"
            referencedColumns: ["id"]
          },
        ]
      }
      bank_balance_snapshots: {
        Row: {
          account_id: string
          blocked: number | null
          checking_balance: number | null
          created_at: string
          created_by: string | null
          id: string
          invest_auto: number | null
          invest_grace: number | null
          invest_redeem: number | null
          ledger_balance: number | null
          overdraft_limit: number | null
          raw: Json | null
          ref_date: string
          source: string
          total_balance: number | null
          total_resources: number | null
        }
        ComputedFields: never
        Insert: {
          account_id: string
          blocked?: number | null
          checking_balance?: number | null
          created_at?: string
          created_by?: string | null
          id?: string
          invest_auto?: number | null
          invest_grace?: number | null
          invest_redeem?: number | null
          ledger_balance?: number | null
          overdraft_limit?: number | null
          raw?: Json | null
          ref_date: string
          source: string
          total_balance?: number | null
          total_resources?: number | null
        }
        Update: {
          account_id?: string
          blocked?: number | null
          checking_balance?: number | null
          created_at?: string
          created_by?: string | null
          id?: string
          invest_auto?: number | null
          invest_grace?: number | null
          invest_redeem?: number | null
          ledger_balance?: number | null
          overdraft_limit?: number | null
          raw?: Json | null
          ref_date?: string
          source?: string
          total_balance?: number | null
          total_resources?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "bank_balance_snapshots_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "accounts"
            referencedColumns: ["id"]
          },
        ]
      }
      bank_statement_entries: {
        Row: {
          account_id: string
          amount: number
          check_number: string | null
          created_at: string
          decided_at: string | null
          decided_by: string | null
          fitid: string
          id: string
          ignore_reason: string | null
          imported_by: string | null
          match_note: string | null
          memo: string | null
          posted_at: string
          raw: Json | null
          source_file: string | null
          status: string
          transaction_id: string | null
          trn_type: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          account_id: string
          amount: number
          check_number?: string | null
          created_at?: string
          decided_at?: string | null
          decided_by?: string | null
          fitid: string
          id?: string
          ignore_reason?: string | null
          imported_by?: string | null
          match_note?: string | null
          memo?: string | null
          posted_at: string
          raw?: Json | null
          source_file?: string | null
          status?: string
          transaction_id?: string | null
          trn_type?: string | null
          updated_at?: string
        }
        Update: {
          account_id?: string
          amount?: number
          check_number?: string | null
          created_at?: string
          decided_at?: string | null
          decided_by?: string | null
          fitid?: string
          id?: string
          ignore_reason?: string | null
          imported_by?: string | null
          match_note?: string | null
          memo?: string | null
          posted_at?: string
          raw?: Json | null
          source_file?: string | null
          status?: string
          transaction_id?: string | null
          trn_type?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "bank_statement_entries_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bank_statement_entries_transaction_id_fkey"
            columns: ["transaction_id"]
            isOneToOne: false
            referencedRelation: "transactions"
            referencedColumns: ["id"]
          },
        ]
      }
      budgets: {
        Row: {
          created_at: string
          created_by: string | null
          dre_line_id: string
          id: string
          month: number
          notes: string | null
          planned_amount: number
          unit_id: string | null
          updated_at: string
          year: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          dre_line_id: string
          id?: string
          month: number
          notes?: string | null
          planned_amount?: number
          unit_id?: string | null
          updated_at?: string
          year: number
        }
        Update: {
          created_at?: string
          created_by?: string | null
          dre_line_id?: string
          id?: string
          month?: number
          notes?: string | null
          planned_amount?: number
          unit_id?: string | null
          updated_at?: string
          year?: number
        }
        Relationships: [
          {
            foreignKeyName: "budgets_dre_line_id_fkey"
            columns: ["dre_line_id"]
            isOneToOne: false
            referencedRelation: "dre_lines"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "budgets_unit_id_fkey"
            columns: ["unit_id"]
            isOneToOne: false
            referencedRelation: "units"
            referencedColumns: ["id"]
          },
        ]
      }
      business_fronts: {
        Row: {
          active: boolean
          created_at: string
          description: string | null
          id: string
          name: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          created_at?: string
          description?: string | null
          id?: string
          name: string
          updated_at?: string
        }
        Update: {
          active?: boolean
          created_at?: string
          description?: string | null
          id?: string
          name?: string
          updated_at?: string
        }
        Relationships: []
      }
      card_statement_entries: {
        Row: {
          account_id: string | null
          amount: number
          card_last4: string | null
          category_id: string | null
          competence_date: string | null
          created_at: string
          decided_at: string | null
          decided_by: string | null
          description: string
          front_id: string | null
          id: string
          imported_by: string | null
          launch_date: string | null
          note: string | null
          payment_method: Database["public"]["Enums"]["payment_method"] | null
          posted_at: string
          row_hash: string
          source_file: string | null
          status: string
          transaction_id: string | null
          unit_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          account_id?: string | null
          amount: number
          card_last4?: string | null
          category_id?: string | null
          competence_date?: string | null
          created_at?: string
          decided_at?: string | null
          decided_by?: string | null
          description: string
          front_id?: string | null
          id?: string
          imported_by?: string | null
          launch_date?: string | null
          note?: string | null
          payment_method?: Database["public"]["Enums"]["payment_method"] | null
          posted_at: string
          row_hash: string
          source_file?: string | null
          status?: string
          transaction_id?: string | null
          unit_id?: string | null
          updated_at?: string
        }
        Update: {
          account_id?: string | null
          amount?: number
          card_last4?: string | null
          category_id?: string | null
          competence_date?: string | null
          created_at?: string
          decided_at?: string | null
          decided_by?: string | null
          description?: string
          front_id?: string | null
          id?: string
          imported_by?: string | null
          launch_date?: string | null
          note?: string | null
          payment_method?: Database["public"]["Enums"]["payment_method"] | null
          posted_at?: string
          row_hash?: string
          source_file?: string | null
          status?: string
          transaction_id?: string | null
          unit_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "card_statement_entries_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "card_statement_entries_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "card_statement_entries_front_id_fkey"
            columns: ["front_id"]
            isOneToOne: false
            referencedRelation: "business_fronts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "card_statement_entries_transaction_id_fkey"
            columns: ["transaction_id"]
            isOneToOne: false
            referencedRelation: "transactions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "card_statement_entries_unit_id_fkey"
            columns: ["unit_id"]
            isOneToOne: false
            referencedRelation: "units"
            referencedColumns: ["id"]
          },
        ]
      }
      categories: {
        Row: {
          active: boolean
          created_at: string
          dre_line_contabil_id: string | null
          dre_line_id: string | null
          id: string
          name: string
          parent_id: string | null
          sort_order: number
          type: Database["public"]["Enums"]["category_type"]
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          created_at?: string
          dre_line_contabil_id?: string | null
          dre_line_id?: string | null
          id?: string
          name: string
          parent_id?: string | null
          sort_order?: number
          type: Database["public"]["Enums"]["category_type"]
          updated_at?: string
        }
        Update: {
          active?: boolean
          created_at?: string
          dre_line_contabil_id?: string | null
          dre_line_id?: string | null
          id?: string
          name?: string
          parent_id?: string | null
          sort_order?: number
          type?: Database["public"]["Enums"]["category_type"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "categories_dre_line_contabil_id_fkey"
            columns: ["dre_line_contabil_id"]
            isOneToOne: false
            referencedRelation: "dre_lines"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "categories_dre_line_id_fkey"
            columns: ["dre_line_id"]
            isOneToOne: false
            referencedRelation: "dre_lines"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "categories_parent_id_fkey"
            columns: ["parent_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["id"]
          },
        ]
      }
      category_split_rules: {
        Row: {
          account_id: string | null
          active: boolean
          allocations: NonNullable<Json>
          category_id: string
          created_at: string
          created_by: string | null
          id: string
          notes: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          account_id?: string | null
          active?: boolean
          allocations?: NonNullable<Json>
          category_id: string
          created_at?: string
          created_by?: string | null
          id?: string
          notes?: string | null
          updated_at?: string
        }
        Update: {
          account_id?: string | null
          active?: boolean
          allocations?: NonNullable<Json>
          category_id?: string
          created_at?: string
          created_by?: string | null
          id?: string
          notes?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "category_split_rules_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "category_split_rules_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["id"]
          },
        ]
      }
      channel_fee_rates: {
        Row: {
          channel: string
          commission_pct: number
          payment_fee_pct: number
          tax_pct: number
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          channel: string
          commission_pct?: number
          payment_fee_pct?: number
          tax_pct?: number
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          channel?: string
          commission_pct?: number
          payment_fee_pct?: number
          tax_pct?: number
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      closed_periods: {
        Row: {
          closed_at: string
          closed_by: string | null
          created_at: string
          id: string
          month: number
          note: string | null
          updated_at: string
          year: number
        }
        ComputedFields: never
        Insert: {
          closed_at?: string
          closed_by?: string | null
          created_at?: string
          id?: string
          month: number
          note?: string | null
          updated_at?: string
          year: number
        }
        Update: {
          closed_at?: string
          closed_by?: string | null
          created_at?: string
          id?: string
          month?: number
          note?: string | null
          updated_at?: string
          year?: number
        }
        Relationships: []
      }
      crm_activities: {
        Row: {
          active: boolean
          company_id: string
          completed: boolean
          created_at: string
          due_date: string | null
          id: string
          kind: string
          notes: string | null
          opportunity_id: string | null
          owner_id: string
          title: string
          unit_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          company_id: string
          completed?: boolean
          created_at?: string
          due_date?: string | null
          id?: string
          kind?: string
          notes?: string | null
          opportunity_id?: string | null
          owner_id?: string
          title: string
          unit_id: string
          updated_at?: string
        }
        Update: {
          active?: boolean
          company_id?: string
          completed?: boolean
          created_at?: string
          due_date?: string | null
          id?: string
          kind?: string
          notes?: string | null
          opportunity_id?: string | null
          owner_id?: string
          title?: string
          unit_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "crm_activities_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "crm_companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "crm_activities_opportunity_id_fkey"
            columns: ["opportunity_id"]
            isOneToOne: false
            referencedRelation: "crm_opportunities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "crm_activities_unit_id_fkey"
            columns: ["unit_id"]
            isOneToOne: false
            referencedRelation: "units"
            referencedColumns: ["id"]
          },
        ]
      }
      crm_companies: {
        Row: {
          active: boolean
          address: string | null
          contact_name: string | null
          created_at: string
          do_not_contact: boolean
          document: string | null
          email: string | null
          external_id: string | null
          id: string
          interest: string
          name: string
          notes: string | null
          owner_id: string
          payment_terms: string | null
          phone: string | null
          segment: string | null
          source: string
          status: string
          unit_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          address?: string | null
          contact_name?: string | null
          created_at?: string
          do_not_contact?: boolean
          document?: string | null
          email?: string | null
          external_id?: string | null
          id?: string
          interest?: string
          name: string
          notes?: string | null
          owner_id?: string
          payment_terms?: string | null
          phone?: string | null
          segment?: string | null
          source?: string
          status?: string
          unit_id: string
          updated_at?: string
        }
        Update: {
          active?: boolean
          address?: string | null
          contact_name?: string | null
          created_at?: string
          do_not_contact?: boolean
          document?: string | null
          email?: string | null
          external_id?: string | null
          id?: string
          interest?: string
          name?: string
          notes?: string | null
          owner_id?: string
          payment_terms?: string | null
          phone?: string | null
          segment?: string | null
          source?: string
          status?: string
          unit_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "crm_companies_unit_id_fkey"
            columns: ["unit_id"]
            isOneToOne: false
            referencedRelation: "units"
            referencedColumns: ["id"]
          },
        ]
      }
      crm_contacts: {
        Row: {
          active: boolean
          company_id: string
          confirmed: boolean
          created_at: string
          email: string | null
          id: string
          name: string
          phone: string | null
          position: string | null
          source: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          company_id: string
          confirmed?: boolean
          created_at?: string
          email?: string | null
          id?: string
          name: string
          phone?: string | null
          position?: string | null
          source?: string
          updated_at?: string
        }
        Update: {
          active?: boolean
          company_id?: string
          confirmed?: boolean
          created_at?: string
          email?: string | null
          id?: string
          name?: string
          phone?: string | null
          position?: string | null
          source?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "crm_contacts_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "crm_companies"
            referencedColumns: ["id"]
          },
        ]
      }
      crm_events: {
        Row: {
          active: boolean
          company_id: string
          created_at: string
          event_date: string
          event_time: string | null
          id: string
          location: string
          notes: string | null
          owner_id: string
          status: string
          title: string
          unit_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          company_id: string
          created_at?: string
          event_date: string
          event_time?: string | null
          id?: string
          location: string
          notes?: string | null
          owner_id: string
          status?: string
          title: string
          unit_id: string
          updated_at?: string
        }
        Update: {
          active?: boolean
          company_id?: string
          created_at?: string
          event_date?: string
          event_time?: string | null
          id?: string
          location?: string
          notes?: string | null
          owner_id?: string
          status?: string
          title?: string
          unit_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "crm_events_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "crm_companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "crm_events_unit_id_fkey"
            columns: ["unit_id"]
            isOneToOne: false
            referencedRelation: "units"
            referencedColumns: ["id"]
          },
        ]
      }
      crm_opportunities: {
        Row: {
          active: boolean
          address: string | null
          attendees: number | null
          closed_at: string | null
          company_id: string
          created_at: string
          delivery_mode: string
          estimated_value: number
          event_date: string | null
          event_id: string | null
          event_time: string | null
          id: string
          loss_reason: string | null
          owner_id: string
          production_unit_id: string | null
          requested_items: string | null
          requirements: string | null
          sale_type: string
          stage: string
          title: string
          unit_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          address?: string | null
          attendees?: number | null
          closed_at?: string | null
          company_id: string
          created_at?: string
          delivery_mode?: string
          estimated_value?: number
          event_date?: string | null
          event_id?: string | null
          event_time?: string | null
          id?: string
          loss_reason?: string | null
          owner_id?: string
          production_unit_id?: string | null
          requested_items?: string | null
          requirements?: string | null
          sale_type?: string
          stage?: string
          title: string
          unit_id: string
          updated_at?: string
        }
        Update: {
          active?: boolean
          address?: string | null
          attendees?: number | null
          closed_at?: string | null
          company_id?: string
          created_at?: string
          delivery_mode?: string
          estimated_value?: number
          event_date?: string | null
          event_id?: string | null
          event_time?: string | null
          id?: string
          loss_reason?: string | null
          owner_id?: string
          production_unit_id?: string | null
          requested_items?: string | null
          requirements?: string | null
          sale_type?: string
          stage?: string
          title?: string
          unit_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "crm_opportunities_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "crm_companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "crm_opportunities_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "crm_events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "crm_opportunities_production_unit_id_fkey"
            columns: ["production_unit_id"]
            isOneToOne: false
            referencedRelation: "units"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "crm_opportunities_unit_id_fkey"
            columns: ["unit_id"]
            isOneToOne: false
            referencedRelation: "units"
            referencedColumns: ["id"]
          },
        ]
      }
      crm_order_items: {
        Row: {
          cookies_per_package: number
          created_at: string
          id: string
          order_id: string
          packages: number
          product_id: string
          unit_cost: number
          unit_price: number
        }
        ComputedFields: never
        Insert: {
          cookies_per_package?: number
          created_at?: string
          id?: string
          order_id: string
          packages?: number
          product_id: string
          unit_cost?: number
          unit_price?: number
        }
        Update: {
          cookies_per_package?: number
          created_at?: string
          id?: string
          order_id?: string
          packages?: number
          product_id?: string
          unit_cost?: number
          unit_price?: number
        }
        Relationships: [
          {
            foreignKeyName: "crm_order_items_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "crm_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "crm_order_items_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "crm_products"
            referencedColumns: ["id"]
          },
        ]
      }
      crm_orders: {
        Row: {
          active: boolean
          company_id: string
          created_at: string
          delivery_date: string | null
          due_date: string | null
          id: string
          notes: string | null
          opportunity_id: string | null
          order_date: string
          owner_id: string
          payment_terms: string
          quantity_boxes: number
          quantity_cookies: number
          seller_name: string | null
          status: string
          total_amount: number
          total_cost: number
          transaction_id: string | null
          unit_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          company_id: string
          created_at?: string
          delivery_date?: string | null
          due_date?: string | null
          id?: string
          notes?: string | null
          opportunity_id?: string | null
          order_date?: string
          owner_id: string
          payment_terms?: string
          quantity_boxes?: number
          quantity_cookies?: number
          seller_name?: string | null
          status?: string
          total_amount?: number
          total_cost?: number
          transaction_id?: string | null
          unit_id: string
          updated_at?: string
        }
        Update: {
          active?: boolean
          company_id?: string
          created_at?: string
          delivery_date?: string | null
          due_date?: string | null
          id?: string
          notes?: string | null
          opportunity_id?: string | null
          order_date?: string
          owner_id?: string
          payment_terms?: string
          quantity_boxes?: number
          quantity_cookies?: number
          seller_name?: string | null
          status?: string
          total_amount?: number
          total_cost?: number
          transaction_id?: string | null
          unit_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "crm_orders_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "crm_companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "crm_orders_opportunity_id_fkey"
            columns: ["opportunity_id"]
            isOneToOne: false
            referencedRelation: "crm_opportunities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "crm_orders_transaction_id_fkey"
            columns: ["transaction_id"]
            isOneToOne: false
            referencedRelation: "transactions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "crm_orders_unit_id_fkey"
            columns: ["unit_id"]
            isOneToOne: false
            referencedRelation: "units"
            referencedColumns: ["id"]
          },
        ]
      }
      crm_products: {
        Row: {
          active: boolean
          code: string | null
          cookies_per_package: number
          created_at: string
          factory_price: number | null
          flavor_type: string | null
          id: string
          name: string
          notes: string | null
          package: string
          price: number
          store_finish_cost: number
          store_pack_cost: number
          transport_pack_cost: number
          updated_at: string
          weight_grams: number | null
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          code?: string | null
          cookies_per_package?: number
          created_at?: string
          factory_price?: number | null
          flavor_type?: string | null
          id?: string
          name: string
          notes?: string | null
          package?: string
          price?: number
          store_finish_cost?: number
          store_pack_cost?: number
          transport_pack_cost?: number
          updated_at?: string
          weight_grams?: number | null
        }
        Update: {
          active?: boolean
          code?: string | null
          cookies_per_package?: number
          created_at?: string
          factory_price?: number | null
          flavor_type?: string | null
          id?: string
          name?: string
          notes?: string | null
          package?: string
          price?: number
          store_finish_cost?: number
          store_pack_cost?: number
          transport_pack_cost?: number
          updated_at?: string
          weight_grams?: number | null
        }
        Relationships: []
      }
      delivery_couriers: {
        Row: {
          active: boolean
          created_at: string
          fixed_daily: number
          id: string
          name: string
          notes: string | null
          per_delivery: number
          phone: string | null
          pix_key: string | null
          unit_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          created_at?: string
          fixed_daily?: number
          id?: string
          name: string
          notes?: string | null
          per_delivery?: number
          phone?: string | null
          pix_key?: string | null
          unit_id?: string | null
          updated_at?: string
        }
        Update: {
          active?: boolean
          created_at?: string
          fixed_daily?: number
          id?: string
          name?: string
          notes?: string | null
          per_delivery?: number
          phone?: string | null
          pix_key?: string | null
          unit_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "delivery_couriers_unit_id_fkey"
            columns: ["unit_id"]
            isOneToOne: false
            referencedRelation: "units"
            referencedColumns: ["id"]
          },
        ]
      }
      delivery_runs: {
        Row: {
          courier_id: string
          created_at: string
          created_by: string | null
          deliveries: number
          extras: number
          fixed_amount: number
          id: string
          notes: string | null
          order_refs: string | null
          per_delivery_amount: number
          run_date: string
          status: string
          unit_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          courier_id: string
          created_at?: string
          created_by?: string | null
          deliveries?: number
          extras?: number
          fixed_amount?: number
          id?: string
          notes?: string | null
          order_refs?: string | null
          per_delivery_amount?: number
          run_date?: string
          status?: string
          unit_id?: string | null
          updated_at?: string
        }
        Update: {
          courier_id?: string
          created_at?: string
          created_by?: string | null
          deliveries?: number
          extras?: number
          fixed_amount?: number
          id?: string
          notes?: string | null
          order_refs?: string | null
          per_delivery_amount?: number
          run_date?: string
          status?: string
          unit_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "delivery_runs_courier_id_fkey"
            columns: ["courier_id"]
            isOneToOne: false
            referencedRelation: "delivery_couriers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "delivery_runs_unit_id_fkey"
            columns: ["unit_id"]
            isOneToOne: false
            referencedRelation: "units"
            referencedColumns: ["id"]
          },
        ]
      }
      dre_lines: {
        Row: {
          active: boolean
          code: string | null
          created_at: string
          formula: string | null
          id: string
          is_subtotal: boolean
          line_type: string | null
          name: string
          parent_id: string | null
          sign: number
          sort_order: number
          view_scope: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          code?: string | null
          created_at?: string
          formula?: string | null
          id?: string
          is_subtotal?: boolean
          line_type?: string | null
          name: string
          parent_id?: string | null
          sign?: number
          sort_order?: number
          view_scope?: string
        }
        Update: {
          active?: boolean
          code?: string | null
          created_at?: string
          formula?: string | null
          id?: string
          is_subtotal?: boolean
          line_type?: string | null
          name?: string
          parent_id?: string | null
          sign?: number
          sort_order?: number
          view_scope?: string
        }
        Relationships: [
          {
            foreignKeyName: "dre_lines_parent_id_fkey"
            columns: ["parent_id"]
            isOneToOne: false
            referencedRelation: "dre_lines"
            referencedColumns: ["id"]
          },
        ]
      }
      factory_batches: {
        Row: {
          created_at: string
          created_by: string | null
          estimated_cost: number
          finished_at: string | null
          id: string
          lost_units: number
          notes: string | null
          planned_units: number
          produced_units: number
          product_id: string
          production_date: string
          real_cost: number
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          estimated_cost?: number
          finished_at?: string | null
          id?: string
          lost_units?: number
          notes?: string | null
          planned_units?: number
          produced_units?: number
          product_id: string
          production_date: string
          real_cost?: number
          status?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          estimated_cost?: number
          finished_at?: string | null
          id?: string
          lost_units?: number
          notes?: string | null
          planned_units?: number
          produced_units?: number
          product_id?: string
          production_date?: string
          real_cost?: number
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "factory_batches_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "crm_products"
            referencedColumns: ["id"]
          },
        ]
      }
      factory_forecasts: {
        Row: {
          created_at: string
          id: string
          product_id: string
          production_date: string
          quantity: number
          unit_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          product_id: string
          production_date: string
          quantity?: number
          unit_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          product_id?: string
          production_date?: string
          quantity?: number
          unit_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "factory_forecasts_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "crm_products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "factory_forecasts_unit_id_fkey"
            columns: ["unit_id"]
            isOneToOne: false
            referencedRelation: "units"
            referencedColumns: ["id"]
          },
        ]
      }
      factory_ingredients: {
        Row: {
          active: boolean
          created_at: string
          id: string
          kind: string
          last_purchase_date: string | null
          last_purchase_order_id: string | null
          last_purchase_tx_id: string | null
          loss_pct: number
          min_stock: number
          name: string
          package_cost: number
          package_size: number
          unit: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          created_at?: string
          id?: string
          kind?: string
          last_purchase_date?: string | null
          last_purchase_order_id?: string | null
          last_purchase_tx_id?: string | null
          loss_pct?: number
          min_stock?: number
          name: string
          package_cost?: number
          package_size?: number
          unit?: string
          updated_at?: string
        }
        Update: {
          active?: boolean
          created_at?: string
          id?: string
          kind?: string
          last_purchase_date?: string | null
          last_purchase_order_id?: string | null
          last_purchase_tx_id?: string | null
          loss_pct?: number
          min_stock?: number
          name?: string
          package_cost?: number
          package_size?: number
          unit?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "factory_ingredients_last_purchase_order_id_fkey"
            columns: ["last_purchase_order_id"]
            isOneToOne: false
            referencedRelation: "purchase_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "factory_ingredients_last_purchase_tx_id_fkey"
            columns: ["last_purchase_tx_id"]
            isOneToOne: false
            referencedRelation: "transactions"
            referencedColumns: ["id"]
          },
        ]
      }
      factory_preparation_items: {
        Row: {
          created_at: string
          id: string
          ingredient_id: string
          preparation_id: string
          quantity: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          ingredient_id: string
          preparation_id: string
          quantity?: number
        }
        Update: {
          created_at?: string
          id?: string
          ingredient_id?: string
          preparation_id?: string
          quantity?: number
        }
        Relationships: [
          {
            foreignKeyName: "factory_preparation_items_ingredient_id_fkey"
            columns: ["ingredient_id"]
            isOneToOne: false
            referencedRelation: "factory_ingredients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "factory_preparation_items_preparation_id_fkey"
            columns: ["preparation_id"]
            isOneToOne: false
            referencedRelation: "factory_ingredients"
            referencedColumns: ["id"]
          },
        ]
      }
      factory_recipe_items: {
        Row: {
          created_at: string
          id: string
          ingredient_id: string
          quantity: number
          recipe_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          ingredient_id: string
          quantity?: number
          recipe_id: string
        }
        Update: {
          created_at?: string
          id?: string
          ingredient_id?: string
          quantity?: number
          recipe_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "factory_recipe_items_ingredient_id_fkey"
            columns: ["ingredient_id"]
            isOneToOne: false
            referencedRelation: "factory_ingredients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "factory_recipe_items_recipe_id_fkey"
            columns: ["recipe_id"]
            isOneToOne: false
            referencedRelation: "factory_recipes"
            referencedColumns: ["id"]
          },
        ]
      }
      factory_recipes: {
        Row: {
          created_at: string
          id: string
          labor_cost: number
          loss_pct: number
          notes: string | null
          overhead_cost: number
          product_id: string
          updated_at: string
          yield_units: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          labor_cost?: number
          loss_pct?: number
          notes?: string | null
          overhead_cost?: number
          product_id: string
          updated_at?: string
          yield_units?: number
        }
        Update: {
          created_at?: string
          id?: string
          labor_cost?: number
          loss_pct?: number
          notes?: string | null
          overhead_cost?: number
          product_id?: string
          updated_at?: string
          yield_units?: number
        }
        Relationships: [
          {
            foreignKeyName: "factory_recipes_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: true
            referencedRelation: "crm_products"
            referencedColumns: ["id"]
          },
        ]
      }
      factory_stock_movements: {
        Row: {
          batch_id: string | null
          created_at: string
          created_by: string | null
          id: string
          ingredient_id: string
          kind: string
          movement_date: string
          notes: string | null
          purchase_order_id: string | null
          quantity: number
          unit_cost: number | null
        }
        ComputedFields: never
        Insert: {
          batch_id?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          ingredient_id: string
          kind: string
          movement_date?: string
          notes?: string | null
          purchase_order_id?: string | null
          quantity: number
          unit_cost?: number | null
        }
        Update: {
          batch_id?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          ingredient_id?: string
          kind?: string
          movement_date?: string
          notes?: string | null
          purchase_order_id?: string | null
          quantity?: number
          unit_cost?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "factory_stock_movements_batch_id_fkey"
            columns: ["batch_id"]
            isOneToOne: false
            referencedRelation: "factory_batches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "factory_stock_movements_ingredient_id_fkey"
            columns: ["ingredient_id"]
            isOneToOne: false
            referencedRelation: "factory_ingredients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "factory_stock_movements_purchase_order_id_fkey"
            columns: ["purchase_order_id"]
            isOneToOne: false
            referencedRelation: "purchase_orders"
            referencedColumns: ["id"]
          },
        ]
      }
      ifood_order_financials: {
        Row: {
          commission: number
          created_at: string
          delivery_cost: number
          expected_payout_date: string | null
          gross_value: number
          id: string
          ifood_promo: number
          merchant_promo: number
          net_value: number
          order_id: string
          paid_at_store: number
          payment_fee: number
          raw: Json | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          commission?: number
          created_at?: string
          delivery_cost?: number
          expected_payout_date?: string | null
          gross_value?: number
          id?: string
          ifood_promo?: number
          merchant_promo?: number
          net_value?: number
          order_id: string
          paid_at_store?: number
          payment_fee?: number
          raw?: Json | null
          updated_at?: string
        }
        Update: {
          commission?: number
          created_at?: string
          delivery_cost?: number
          expected_payout_date?: string | null
          gross_value?: number
          id?: string
          ifood_promo?: number
          merchant_promo?: number
          net_value?: number
          order_id?: string
          paid_at_store?: number
          payment_fee?: number
          raw?: Json | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "ifood_order_financials_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: true
            referencedRelation: "ifood_orders"
            referencedColumns: ["id"]
          },
        ]
      }
      ifood_order_items: {
        Row: {
          ean: string | null
          external_code: string | null
          id: string
          line_no: number
          name: string
          options_price: number
          order_id: string
          quantity: number
          total_price: number
          unit_price: number
        }
        ComputedFields: never
        Insert: {
          ean?: string | null
          external_code?: string | null
          id?: string
          line_no: number
          name: string
          options_price?: number
          order_id: string
          quantity?: number
          total_price?: number
          unit_price?: number
        }
        Update: {
          ean?: string | null
          external_code?: string | null
          id?: string
          line_no?: number
          name?: string
          options_price?: number
          order_id?: string
          quantity?: number
          total_price?: number
          unit_price?: number
        }
        Relationships: [
          {
            foreignKeyName: "ifood_order_items_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "ifood_orders"
            referencedColumns: ["id"]
          },
        ]
      }
      ifood_orders: {
        Row: {
          additional_fees: number
          benefits_total: number
          created_at: string
          delivered_by: string | null
          delivery_fee: number
          display_id: string | null
          id: string
          ifood_order_id: string
          order_amount: number
          order_type: string | null
          ordered_at: string | null
          payment_method: string | null
          raw: Json | null
          status: string | null
          store_id: string
          sub_total: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          additional_fees?: number
          benefits_total?: number
          created_at?: string
          delivered_by?: string | null
          delivery_fee?: number
          display_id?: string | null
          id?: string
          ifood_order_id: string
          order_amount?: number
          order_type?: string | null
          ordered_at?: string | null
          payment_method?: string | null
          raw?: Json | null
          status?: string | null
          store_id: string
          sub_total?: number
          updated_at?: string
        }
        Update: {
          additional_fees?: number
          benefits_total?: number
          created_at?: string
          delivered_by?: string | null
          delivery_fee?: number
          display_id?: string | null
          id?: string
          ifood_order_id?: string
          order_amount?: number
          order_type?: string | null
          ordered_at?: string | null
          payment_method?: string | null
          raw?: Json | null
          status?: string | null
          store_id?: string
          sub_total?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "ifood_orders_store_id_fkey"
            columns: ["store_id"]
            isOneToOne: false
            referencedRelation: "ifood_stores"
            referencedColumns: ["id"]
          },
        ]
      }
      ifood_payout_postings: {
        Row: {
          created_at: string
          created_by: string | null
          expense_ids: string[]
          gross: number
          id: string
          net: number
          receivable_id: string
          store_id: string
          week_start: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          expense_ids?: string[]
          gross?: number
          id?: string
          net?: number
          receivable_id: string
          store_id: string
          week_start: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          expense_ids?: string[]
          gross?: number
          id?: string
          net?: number
          receivable_id?: string
          store_id?: string
          week_start?: string
        }
        Relationships: [
          {
            foreignKeyName: "ifood_payout_postings_receivable_id_fkey"
            columns: ["receivable_id"]
            isOneToOne: false
            referencedRelation: "transactions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ifood_payout_postings_store_id_fkey"
            columns: ["store_id"]
            isOneToOne: false
            referencedRelation: "ifood_stores"
            referencedColumns: ["id"]
          },
        ]
      }
      ifood_settlements: {
        Row: {
          created_at: string
          external_id: string
          gross: number
          id: string
          net: number
          payment_date: string | null
          period_end: string | null
          period_start: string | null
          raw: Json | null
          status: string | null
          store_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          external_id: string
          gross?: number
          id?: string
          net?: number
          payment_date?: string | null
          period_end?: string | null
          period_start?: string | null
          raw?: Json | null
          status?: string | null
          store_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          external_id?: string
          gross?: number
          id?: string
          net?: number
          payment_date?: string | null
          period_end?: string | null
          period_start?: string | null
          raw?: Json | null
          status?: string | null
          store_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "ifood_settlements_store_id_fkey"
            columns: ["store_id"]
            isOneToOne: false
            referencedRelation: "ifood_stores"
            referencedColumns: ["id"]
          },
        ]
      }
      ifood_stores: {
        Row: {
          active: boolean
          created_at: string
          id: string
          last_error: string | null
          last_sync_at: string | null
          merchant_id: string | null
          name: string
          secret_prefix: string | null
          unit_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          created_at?: string
          id?: string
          last_error?: string | null
          last_sync_at?: string | null
          merchant_id?: string | null
          name: string
          secret_prefix?: string | null
          unit_id?: string | null
          updated_at?: string
        }
        Update: {
          active?: boolean
          created_at?: string
          id?: string
          last_error?: string | null
          last_sync_at?: string | null
          merchant_id?: string | null
          name?: string
          secret_prefix?: string | null
          unit_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "ifood_stores_unit_id_fkey"
            columns: ["unit_id"]
            isOneToOne: false
            referencedRelation: "units"
            referencedColumns: ["id"]
          },
        ]
      }
      kaikin_messages: {
        Row: {
          content: string
          created_at: string
          id: string
          role: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          content?: string
          created_at?: string
          id?: string
          role: string
          user_id: string
        }
        Update: {
          content?: string
          created_at?: string
          id?: string
          role?: string
          user_id?: string
        }
        Relationships: []
      }
      kaikin_usage: {
        Row: {
          bucket: string
          used: number
          user_id: string
          window_start: string
        }
        ComputedFields: never
        Insert: {
          bucket: string
          used?: number
          user_id: string
          window_start: string
        }
        Update: {
          bucket?: string
          used?: number
          user_id?: string
          window_start?: string
        }
        Relationships: []
      }
      ofx_import_rules: {
        Row: {
          account_id: string | null
          active: boolean
          allocations: Json | null
          applies_to: string
          category_id: string | null
          created_at: string
          created_by: string | null
          exclude_pattern: string | null
          front_id: string | null
          id: string
          match_type: string
          max_amount: number | null
          min_amount: number | null
          origin: string
          partner_id: string | null
          pattern: string
          priority: number
          unit_id: string | null
          updated_at: string
          use_statement_unit: boolean
        }
        ComputedFields: never
        Insert: {
          account_id?: string | null
          active?: boolean
          allocations?: Json | null
          applies_to?: string
          category_id?: string | null
          created_at?: string
          created_by?: string | null
          exclude_pattern?: string | null
          front_id?: string | null
          id?: string
          match_type?: string
          max_amount?: number | null
          min_amount?: number | null
          origin?: string
          partner_id?: string | null
          pattern: string
          priority?: number
          unit_id?: string | null
          updated_at?: string
          use_statement_unit?: boolean
        }
        Update: {
          account_id?: string | null
          active?: boolean
          allocations?: Json | null
          applies_to?: string
          category_id?: string | null
          created_at?: string
          created_by?: string | null
          exclude_pattern?: string | null
          front_id?: string | null
          id?: string
          match_type?: string
          max_amount?: number | null
          min_amount?: number | null
          origin?: string
          partner_id?: string | null
          pattern?: string
          priority?: number
          unit_id?: string | null
          updated_at?: string
          use_statement_unit?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "ofx_import_rules_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ofx_import_rules_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ofx_import_rules_front_id_fkey"
            columns: ["front_id"]
            isOneToOne: false
            referencedRelation: "business_fronts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ofx_import_rules_partner_id_fkey"
            columns: ["partner_id"]
            isOneToOne: false
            referencedRelation: "partners"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ofx_import_rules_unit_id_fkey"
            columns: ["unit_id"]
            isOneToOne: false
            referencedRelation: "units"
            referencedColumns: ["id"]
          },
        ]
      }
      partners: {
        Row: {
          active: boolean
          bank_account: string | null
          bank_agency: string | null
          bank_name: string | null
          created_at: string
          document: string | null
          email: string | null
          id: string
          name: string
          notes: string | null
          phone: string | null
          pix_key: string | null
          pix_key_type: string | null
          type: Database["public"]["Enums"]["partner_type"]
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          bank_account?: string | null
          bank_agency?: string | null
          bank_name?: string | null
          created_at?: string
          document?: string | null
          email?: string | null
          id?: string
          name: string
          notes?: string | null
          phone?: string | null
          pix_key?: string | null
          pix_key_type?: string | null
          type?: Database["public"]["Enums"]["partner_type"]
          updated_at?: string
        }
        Update: {
          active?: boolean
          bank_account?: string | null
          bank_agency?: string | null
          bank_name?: string | null
          created_at?: string
          document?: string | null
          email?: string | null
          id?: string
          name?: string
          notes?: string | null
          phone?: string | null
          pix_key?: string | null
          pix_key_type?: string | null
          type?: Database["public"]["Enums"]["partner_type"]
          updated_at?: string
        }
        Relationships: []
      }
      pricing_baselines: {
        Row: {
          factory_cost: number | null
          factory_margin_pct: number | null
          product_id: string
          reviewed_at: string
          reviewed_by: string | null
          store_cost: number | null
          store_margin_pct: number | null
        }
        ComputedFields: never
        Insert: {
          factory_cost?: number | null
          factory_margin_pct?: number | null
          product_id: string
          reviewed_at?: string
          reviewed_by?: string | null
          store_cost?: number | null
          store_margin_pct?: number | null
        }
        Update: {
          factory_cost?: number | null
          factory_margin_pct?: number | null
          product_id?: string
          reviewed_at?: string
          reviewed_by?: string | null
          store_cost?: number | null
          store_margin_pct?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "pricing_baselines_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: true
            referencedRelation: "crm_products"
            referencedColumns: ["id"]
          },
        ]
      }
      pricing_history: {
        Row: {
          changed_at: string
          changed_by: string | null
          entity: string
          entity_id: string
          field: string
          id: string
          new_value: number | null
          old_value: number | null
        }
        ComputedFields: never
        Insert: {
          changed_at?: string
          changed_by?: string | null
          entity: string
          entity_id: string
          field: string
          id?: string
          new_value?: number | null
          old_value?: number | null
        }
        Update: {
          changed_at?: string
          changed_by?: string | null
          entity?: string
          entity_id?: string
          field?: string
          id?: string
          new_value?: number | null
          old_value?: number | null
        }
        Relationships: []
      }
      pricing_sheet_links: {
        Row: {
          created_at: string
          id: string
          kind: string
          sheet_key: string
          target_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          kind: string
          sheet_key: string
          target_id: string
        }
        Update: {
          created_at?: string
          id?: string
          kind?: string
          sheet_key?: string
          target_id?: string
        }
        Relationships: []
      }
      product_stock_movements: {
        Row: {
          batch_id: string | null
          created_at: string
          created_by: string | null
          id: string
          kind: string
          movement_date: string
          notes: string | null
          product_id: string
          quantity: number
          transfer_id: string | null
          unit_id: string | null
        }
        ComputedFields: never
        Insert: {
          batch_id?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          kind: string
          movement_date?: string
          notes?: string | null
          product_id: string
          quantity: number
          transfer_id?: string | null
          unit_id?: string | null
        }
        Update: {
          batch_id?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          kind?: string
          movement_date?: string
          notes?: string | null
          product_id?: string
          quantity?: number
          transfer_id?: string | null
          unit_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "product_stock_movements_batch_id_fkey"
            columns: ["batch_id"]
            isOneToOne: false
            referencedRelation: "factory_batches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "product_stock_movements_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "crm_products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "product_stock_movements_transfer_id_fkey"
            columns: ["transfer_id"]
            isOneToOne: false
            referencedRelation: "store_transfers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "product_stock_movements_unit_id_fkey"
            columns: ["unit_id"]
            isOneToOne: false
            referencedRelation: "units"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          avatar_url: string | null
          created_at: string
          email: string | null
          full_name: string
          id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          avatar_url?: string | null
          created_at?: string
          email?: string | null
          full_name?: string
          id: string
          updated_at?: string
        }
        Update: {
          avatar_url?: string | null
          created_at?: string
          email?: string | null
          full_name?: string
          id?: string
          updated_at?: string
        }
        Relationships: []
      }
      purchase_order_items: {
        Row: {
          created_at: string
          id: string
          ingredient_id: string
          order_id: string
          package_cost: number
          packages: number
          quantity: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          ingredient_id: string
          order_id: string
          package_cost?: number
          packages?: number
          quantity?: number
        }
        Update: {
          created_at?: string
          id?: string
          ingredient_id?: string
          order_id?: string
          package_cost?: number
          packages?: number
          quantity?: number
        }
        Relationships: [
          {
            foreignKeyName: "purchase_order_items_ingredient_id_fkey"
            columns: ["ingredient_id"]
            isOneToOne: false
            referencedRelation: "factory_ingredients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "purchase_order_items_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "purchase_orders"
            referencedColumns: ["id"]
          },
        ]
      }
      purchase_orders: {
        Row: {
          created_at: string
          created_by: string | null
          expected_date: string | null
          id: string
          nfe_access_key: string | null
          notes: string | null
          number: string
          partner_id: string | null
          received_at: string | null
          status: string
          total: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          expected_date?: string | null
          id?: string
          nfe_access_key?: string | null
          notes?: string | null
          number?: string
          partner_id?: string | null
          received_at?: string | null
          status?: string
          total?: number
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          expected_date?: string | null
          id?: string
          nfe_access_key?: string | null
          notes?: string | null
          number?: string
          partner_id?: string | null
          received_at?: string | null
          status?: string
          total?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "purchase_orders_partner_id_fkey"
            columns: ["partner_id"]
            isOneToOne: false
            referencedRelation: "partners"
            referencedColumns: ["id"]
          },
        ]
      }
      report_templates: {
        Row: {
          active: boolean
          config: NonNullable<Json>
          created_at: string
          created_by: string | null
          id: string
          is_default: boolean
          name: string
          type: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          config?: NonNullable<Json>
          created_at?: string
          created_by?: string | null
          id?: string
          is_default?: boolean
          name: string
          type?: string
          updated_at?: string
        }
        Update: {
          active?: boolean
          config?: NonNullable<Json>
          created_at?: string
          created_by?: string | null
          id?: string
          is_default?: boolean
          name?: string
          type?: string
          updated_at?: string
        }
        Relationships: []
      }
      saipos_sales_postings: {
        Row: {
          created_at: string
          created_by: string | null
          gross: number
          id: string
          month: string
          orders: number
          transaction_id: string
          unit_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          gross?: number
          id?: string
          month: string
          orders?: number
          transaction_id: string
          unit_id: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          gross?: number
          id?: string
          month?: string
          orders?: number
          transaction_id?: string
          unit_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "saipos_sales_postings_transaction_id_fkey"
            columns: ["transaction_id"]
            isOneToOne: false
            referencedRelation: "transactions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "saipos_sales_postings_unit_id_fkey"
            columns: ["unit_id"]
            isOneToOne: false
            referencedRelation: "units"
            referencedColumns: ["id"]
          },
        ]
      }
      store_item_reports: {
        Row: {
          created_at: string
          id: string
          imported_by: string | null
          items: NonNullable<Json>
          month: string
          options: NonNullable<Json>
          period_from: string | null
          period_to: string | null
          revenue: number
          source_file: string | null
          unit_id: string
          units: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          imported_by?: string | null
          items?: NonNullable<Json>
          month: string
          options?: NonNullable<Json>
          period_from?: string | null
          period_to?: string | null
          revenue?: number
          source_file?: string | null
          unit_id: string
          units?: number
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          imported_by?: string | null
          items?: NonNullable<Json>
          month?: string
          options?: NonNullable<Json>
          period_from?: string | null
          period_to?: string | null
          revenue?: number
          source_file?: string | null
          unit_id?: string
          units?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "store_item_reports_unit_id_fkey"
            columns: ["unit_id"]
            isOneToOne: false
            referencedRelation: "units"
            referencedColumns: ["id"]
          },
        ]
      }
      store_sales: {
        Row: {
          channel: string
          created_at: string
          delivery_fee: number
          discount: number
          external_id: string
          gross: number
          id: string
          imported_by: string | null
          net: number
          payment_method: string | null
          raw: Json | null
          sale_type: string | null
          sold_at: string | null
          source_file: string | null
          status: string | null
          unit_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          channel?: string
          created_at?: string
          delivery_fee?: number
          discount?: number
          external_id: string
          gross?: number
          id?: string
          imported_by?: string | null
          net?: number
          payment_method?: string | null
          raw?: Json | null
          sale_type?: string | null
          sold_at?: string | null
          source_file?: string | null
          status?: string | null
          unit_id?: string | null
          updated_at?: string
        }
        Update: {
          channel?: string
          created_at?: string
          delivery_fee?: number
          discount?: number
          external_id?: string
          gross?: number
          id?: string
          imported_by?: string | null
          net?: number
          payment_method?: string | null
          raw?: Json | null
          sale_type?: string | null
          sold_at?: string | null
          source_file?: string | null
          status?: string | null
          unit_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "store_sales_unit_id_fkey"
            columns: ["unit_id"]
            isOneToOne: false
            referencedRelation: "units"
            referencedColumns: ["id"]
          },
        ]
      }
      store_transfer_items: {
        Row: {
          created_at: string
          dispatched_qty: number | null
          id: string
          product_id: string
          received_qty: number | null
          requested_qty: number
          transfer_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          dispatched_qty?: number | null
          id?: string
          product_id: string
          received_qty?: number | null
          requested_qty?: number
          transfer_id: string
        }
        Update: {
          created_at?: string
          dispatched_qty?: number | null
          id?: string
          product_id?: string
          received_qty?: number | null
          requested_qty?: number
          transfer_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "store_transfer_items_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "crm_products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "store_transfer_items_transfer_id_fkey"
            columns: ["transfer_id"]
            isOneToOne: false
            referencedRelation: "store_transfers"
            referencedColumns: ["id"]
          },
        ]
      }
      store_transfers: {
        Row: {
          created_at: string
          created_by: string | null
          dispatched_at: string | null
          id: string
          notes: string | null
          number: string
          received_at: string | null
          requested_date: string
          status: string
          unit_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          dispatched_at?: string | null
          id?: string
          notes?: string | null
          number?: string
          received_at?: string | null
          requested_date?: string
          status?: string
          unit_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          dispatched_at?: string | null
          id?: string
          notes?: string | null
          number?: string
          received_at?: string | null
          requested_date?: string
          status?: string
          unit_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "store_transfers_unit_id_fkey"
            columns: ["unit_id"]
            isOneToOne: false
            referencedRelation: "units"
            referencedColumns: ["id"]
          },
        ]
      }
      transaction_allocations: {
        Row: {
          allocation_type: Database["public"]["Enums"]["allocation_type"]
          amount: number | null
          created_at: string
          front_id: string | null
          id: string
          percentage: number | null
          transaction_id: string
          unit_id: string | null
        }
        ComputedFields: never
        Insert: {
          allocation_type?: Database["public"]["Enums"]["allocation_type"]
          amount?: number | null
          created_at?: string
          front_id?: string | null
          id?: string
          percentage?: number | null
          transaction_id: string
          unit_id?: string | null
        }
        Update: {
          allocation_type?: Database["public"]["Enums"]["allocation_type"]
          amount?: number | null
          created_at?: string
          front_id?: string | null
          id?: string
          percentage?: number | null
          transaction_id?: string
          unit_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "transaction_allocations_front_id_fkey"
            columns: ["front_id"]
            isOneToOne: false
            referencedRelation: "business_fronts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "transaction_allocations_transaction_id_fkey"
            columns: ["transaction_id"]
            isOneToOne: false
            referencedRelation: "transactions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "transaction_allocations_unit_id_fkey"
            columns: ["unit_id"]
            isOneToOne: false
            referencedRelation: "units"
            referencedColumns: ["id"]
          },
        ]
      }
      transaction_reviews: {
        Row: {
          created_at: string
          id: string
          note: string | null
          reviewed_at: string
          reviewed_by: string | null
          status: Database["public"]["Enums"]["review_status"]
          transaction_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          note?: string | null
          reviewed_at?: string
          reviewed_by?: string | null
          status?: Database["public"]["Enums"]["review_status"]
          transaction_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          note?: string | null
          reviewed_at?: string
          reviewed_by?: string | null
          status?: Database["public"]["Enums"]["review_status"]
          transaction_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "transaction_reviews_transaction_id_fkey"
            columns: ["transaction_id"]
            isOneToOne: true
            referencedRelation: "transactions"
            referencedColumns: ["id"]
          },
        ]
      }
      transactions: {
        Row: {
          account_id: string | null
          affects_cashflow: boolean
          affects_dre: boolean
          amount: number
          card_sale_group_id: string | null
          category_id: string | null
          competence_date: string
          created_at: string
          created_by: string | null
          description: string
          due_date: string | null
          front_id: string | null
          id: string
          installment_group_id: string | null
          installment_number: number | null
          installment_total: number | null
          internal_transfer_group_id: string | null
          is_recurring: boolean
          is_reversal: boolean
          last_recurrence_generated_at: string | null
          net_amount: number
          notes: string | null
          partner_id: string | null
          payment_date: string | null
          payment_method: Database["public"]["Enums"]["payment_method"] | null
          recurrence_end_date: string | null
          recurrence_frequency:
            | Database["public"]["Enums"]["recurrence_frequency"]
            | null
          recurrence_parent_id: string | null
          status: Database["public"]["Enums"]["transaction_status"]
          tax_amount: number
          type: Database["public"]["Enums"]["transaction_type"]
          unit_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          account_id?: string | null
          affects_cashflow?: boolean
          affects_dre?: boolean
          amount: number
          card_sale_group_id?: string | null
          category_id?: string | null
          competence_date: string
          created_at?: string
          created_by?: string | null
          description: string
          due_date?: string | null
          front_id?: string | null
          id?: string
          installment_group_id?: string | null
          installment_number?: number | null
          installment_total?: number | null
          internal_transfer_group_id?: string | null
          is_recurring?: boolean
          is_reversal?: boolean
          last_recurrence_generated_at?: string | null
          net_amount?: number
          notes?: string | null
          partner_id?: string | null
          payment_date?: string | null
          payment_method?: Database["public"]["Enums"]["payment_method"] | null
          recurrence_end_date?: string | null
          recurrence_frequency?:
            | Database["public"]["Enums"]["recurrence_frequency"]
            | null
          recurrence_parent_id?: string | null
          status?: Database["public"]["Enums"]["transaction_status"]
          tax_amount?: number
          type: Database["public"]["Enums"]["transaction_type"]
          unit_id?: string | null
          updated_at?: string
        }
        Update: {
          account_id?: string | null
          affects_cashflow?: boolean
          affects_dre?: boolean
          amount?: number
          card_sale_group_id?: string | null
          category_id?: string | null
          competence_date?: string
          created_at?: string
          created_by?: string | null
          description?: string
          due_date?: string | null
          front_id?: string | null
          id?: string
          installment_group_id?: string | null
          installment_number?: number | null
          installment_total?: number | null
          internal_transfer_group_id?: string | null
          is_recurring?: boolean
          is_reversal?: boolean
          last_recurrence_generated_at?: string | null
          net_amount?: number
          notes?: string | null
          partner_id?: string | null
          payment_date?: string | null
          payment_method?: Database["public"]["Enums"]["payment_method"] | null
          recurrence_end_date?: string | null
          recurrence_frequency?:
            | Database["public"]["Enums"]["recurrence_frequency"]
            | null
          recurrence_parent_id?: string | null
          status?: Database["public"]["Enums"]["transaction_status"]
          tax_amount?: number
          type?: Database["public"]["Enums"]["transaction_type"]
          unit_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "transactions_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "transactions_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "transactions_front_id_fkey"
            columns: ["front_id"]
            isOneToOne: false
            referencedRelation: "business_fronts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "transactions_partner_id_fkey"
            columns: ["partner_id"]
            isOneToOne: false
            referencedRelation: "partners"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "transactions_recurrence_parent_id_fkey"
            columns: ["recurrence_parent_id"]
            isOneToOne: false
            referencedRelation: "transactions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "transactions_unit_id_fkey"
            columns: ["unit_id"]
            isOneToOne: false
            referencedRelation: "units"
            referencedColumns: ["id"]
          },
        ]
      }
      units: {
        Row: {
          active: boolean
          code: string | null
          created_at: string
          id: string
          name: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          code?: string | null
          created_at?: string
          id?: string
          name: string
          updated_at?: string
        }
        Update: {
          active?: boolean
          code?: string | null
          created_at?: string
          id?: string
          name?: string
          updated_at?: string
        }
        Relationships: []
      }
      user_roles: {
        Row: {
          created_at: string
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
      user_units: {
        Row: {
          created_at: string
          id: string
          unit_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          unit_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          unit_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_units_unit_id_fkey"
            columns: ["unit_id"]
            isOneToOne: false
            referencedRelation: "units"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      advance_store_transfer: {
        Args: { p_qty: Json; p_step: string; p_transfer: string }
        Returns: undefined
      }
      apply_bulk_prices: { Args: { p: Json }; Returns: number }
      apply_ifood_conciliation: { Args: { p: Json }; Returns: Json }
      apply_pricing_sheet: { Args: { p: Json }; Returns: Json }
      apply_saipos_codes: { Args: { p: Json }; Returns: number }
      create_transaction_from_card_entry: {
        Args: { p_entry_id: string }
        Returns: string
      }
      create_transaction_from_entries: {
        Args: {
          p_allocations?: Json
          p_entry_ids: string[]
          p_note?: string
          p_tx: Json
        }
        Returns: string
      }
      create_transactions_with_allocations: {
        Args: { p_allocations?: Json; p_rows: Json }
        Returns: string[]
      }
      crm_can_access: {
        Args: { p_owner: string; p_unit: string }
        Returns: boolean
      }
      dash_alerts: {
        Args: { p_front: string; p_today: string; p_unit: string }
        Returns: Json
      }
      dash_balance: {
        Args: { p_front: string; p_today: string; p_unit: string }
        Returns: Json
      }
      dash_categories: {
        Args: {
          p_from: string
          p_front: string
          p_prov: boolean
          p_to: string
          p_type: string
          p_unit: string
        }
        Returns: Json
      }
      dash_categories_comp: {
        Args: {
          p_from: string
          p_front: string
          p_prov: boolean
          p_to: string
          p_type: string
          p_unit: string
        }
        Returns: Json
      }
      dash_filtered_value: {
        Args: {
          p_front: string
          p_total: number
          p_tx: string
          p_tx_front: string
          p_tx_unit: string
          p_unit: string
        }
        Returns: number
      }
      dash_kpis: {
        Args: {
          p_from: string
          p_front: string
          p_prov: boolean
          p_to: string
          p_unit: string
        }
        Returns: Json
      }
      dash_kpis_comp: {
        Args: {
          p_from: string
          p_front: string
          p_prov: boolean
          p_to: string
          p_unit: string
        }
        Returns: Json
      }
      dash_monthly: {
        Args: { p_from: string; p_front: string; p_to: string; p_unit: string }
        Returns: Json
      }
      dash_monthly_comp: {
        Args: { p_from: string; p_front: string; p_to: string; p_unit: string }
        Returns: Json
      }
      dash_ranking: {
        Args: {
          p_from: string
          p_front: string
          p_prov: boolean
          p_to: string
          p_unit: string
        }
        Returns: Json
      }
      dash_ranking_comp: {
        Args: {
          p_from: string
          p_front: string
          p_prov: boolean
          p_to: string
          p_unit: string
        }
        Returns: Json
      }
      dash_rows: {
        Args: { p_from: string; p_front: string; p_to: string; p_unit: string }
        Returns: {
          category_id: string
          competence_date: string
          id: string
          payment_date: string
          pip: boolean
          pipv: boolean
          total: number
          type: Database["public"]["Enums"]["transaction_type"]
          unit_id: string
          val: number
          vip: boolean
          vipv: boolean
        }[]
      }
      dash_rows_comp: {
        Args: { p_from: string; p_front: string; p_to: string; p_unit: string }
        Returns: {
          category_id: string
          competence_date: string
          id: string
          payment_date: string
          pip: boolean
          pipv: boolean
          total: number
          type: Database["public"]["Enums"]["transaction_type"]
          unit_id: string
          val: number
          vip: boolean
          vipv: boolean
        }[]
      }
      dash_split_by_unit: {
        Args: { p_total: number; p_tx: string; p_tx_unit: string }
        Returns: {
          unit_id: string
          value: number
        }[]
      }
      dashboard_summary: {
        Args: {
          p_from: string
          p_front?: string
          p_include_provisioned?: boolean
          p_to: string
          p_today?: string
          p_unit?: string
        }
        Returns: Json
      }
      dashboard_summary_comp: {
        Args: {
          p_from: string
          p_front?: string
          p_to: string
          p_today?: string
          p_unit?: string
        }
        Returns: Json
      }
      delete_transaction_with_children: {
        Args: { p_id: string }
        Returns: Json
      }
      generate_recurring_transactions: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      has_any_role: { Args: { _user_id: string }; Returns: boolean }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      is_period_closed: { Args: { _d: string }; Returns: boolean }
      kaikin_consume: {
        Args: { p_per_day: number; p_per_minute: number }
        Returns: Json
      }
      log_reconciliation_fix: {
        Args: { _new_data: Json; _old_data: Json; _record_id: string }
        Returns: string
      }
      log_transaction_action: {
        Args: {
          _action: string
          _context?: string
          _new_data: Json
          _old_data: Json
          _record_id: string
        }
        Returns: string
      }
      post_ifood_payout_week: { Args: { p: Json }; Returns: Json }
      register_internal_transfer: {
        Args: { p_in_entry: string; p_out_entry: string }
        Returns: string
      }
      sales_dashboard: {
        Args: { p_from: string; p_to: string; p_unit?: string }
        Returns: Json
      }
      undo_internal_transfer: { Args: { p_entry_id: string }; Returns: boolean }
      unlink_statement_entries: {
        Args: { p_entry_ids: string[] }
        Returns: Json
      }
      update_transaction_with_allocations: {
        Args: { p_allocations?: Json; p_id: string; p_patch: Json }
        Returns: undefined
      }
    }
    Enums: {
      allocation_type: "percentual" | "valor"
      app_role:
        | "admin"
        | "financeiro"
        | "gerente_unidade"
        | "operador"
        | "vendedor"
        | "consulta"
      category_type: "receita" | "despesa"
      partner_type: "fornecedor" | "cliente" | "ambos"
      payment_method:
        | "dinheiro"
        | "pix"
        | "cartao_credito"
        | "cartao_debito"
        | "boleto"
        | "transferencia"
        | "cheque"
        | "outro"
      recurrence_frequency: "semanal" | "mensal" | "anual"
      review_status: "pending" | "reviewed" | "corrected" | "ignored"
      transaction_status:
        | "pendente"
        | "pago"
        | "recebido"
        | "cancelado"
        | "agendado"
      transaction_type: "receita" | "despesa"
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
    Enums: {
      allocation_type: ["percentual", "valor"],
      app_role: [
        "admin",
        "financeiro",
        "gerente_unidade",
        "operador",
        "vendedor",
        "consulta",
      ],
      category_type: ["receita", "despesa"],
      partner_type: ["fornecedor", "cliente", "ambos"],
      payment_method: [
        "dinheiro",
        "pix",
        "cartao_credito",
        "cartao_debito",
        "boleto",
        "transferencia",
        "cheque",
        "outro",
      ],
      recurrence_frequency: ["semanal", "mensal", "anual"],
      review_status: ["pending", "reviewed", "corrected", "ignored"],
      transaction_status: [
        "pendente",
        "pago",
        "recebido",
        "cancelado",
        "agendado",
      ],
      transaction_type: ["receita", "despesa"],
    },
  },
} as const
