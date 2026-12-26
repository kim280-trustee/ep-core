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
      brands: {
        Row: {
          code: string | null
          created_at: string
          description: string | null
          id: string
          logo_url: string | null
          name: string
          status: string
          store_id: string
          tenant_id: string
          updated_at: string
        }
        Insert: {
          code?: string | null
          created_at?: string
          description?: string | null
          id?: string
          logo_url?: string | null
          name: string
          status?: string
          store_id: string
          tenant_id: string
          updated_at?: string
        }
        Update: {
          code?: string | null
          created_at?: string
          description?: string | null
          id?: string
          logo_url?: string | null
          name?: string
          status?: string
          store_id?: string
          tenant_id?: string
          updated_at?: string
        }
        Relationships: []
      }
      categories: {
        Row: {
          created_at: string
          description: string | null
          id: string
          name: string
          parent_id: string | null
          status: string
          store_id: string
          tenant_id: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          description?: string | null
          id?: string
          name: string
          parent_id?: string | null
          status?: string
          store_id: string
          tenant_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          description?: string | null
          id?: string
          name?: string
          parent_id?: string | null
          status?: string
          store_id?: string
          tenant_id?: string
          updated_at?: string
        }
        Relationships: []
      }
      company_settings: {
        Row: {
          business_name: string
          created_at: string | null
          id: string
          invoice_prefix: string | null
          receipt_prefix: string | null
          tax_enabled: boolean | null
          tax_rate: number | null
          tenant_id: string
          updated_at: string | null
        }
        Insert: {
          business_name: string
          created_at?: string | null
          id?: string
          invoice_prefix?: string | null
          receipt_prefix?: string | null
          tax_enabled?: boolean | null
          tax_rate?: number | null
          tenant_id: string
          updated_at?: string | null
        }
        Update: {
          business_name?: string
          created_at?: string | null
          id?: string
          invoice_prefix?: string | null
          receipt_prefix?: string | null
          tax_enabled?: boolean | null
          tax_rate?: number | null
          tenant_id?: string
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "company_settings_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      customers: {
        Row: {
          address: string | null
          created_at: string
          credit_limit: number | null
          customer_type: string
          email: string | null
          id: string
          name: string
          phone: string | null
          status: string
          store_id: string
          tax_number: string | null
          tenant_id: string
          updated_at: string
        }
        Insert: {
          address?: string | null
          created_at?: string
          credit_limit?: number | null
          customer_type?: string
          email?: string | null
          id?: string
          name: string
          phone?: string | null
          status?: string
          store_id: string
          tax_number?: string | null
          tenant_id: string
          updated_at?: string
        }
        Update: {
          address?: string | null
          created_at?: string
          credit_limit?: number | null
          customer_type?: string
          email?: string | null
          id?: string
          name?: string
          phone?: string | null
          status?: string
          store_id?: string
          tax_number?: string | null
          tenant_id?: string
          updated_at?: string
        }
        Relationships: []
      }
      expenses: {
        Row: {
          amount: number
          category: string
          created_at: string
          currency: string
          description: string
          expense_date: string
          id: string
          store_id: string
          tenant_id: string
          updated_at: string
        }
        Insert: {
          amount: number
          category: string
          created_at: string
          currency: string
          description: string
          expense_date: string
          id: string
          store_id: string
          tenant_id: string
          updated_at: string
        }
        Update: {
          amount?: number
          category?: string
          created_at?: string
          currency?: string
          description?: string
          expense_date?: string
          id?: string
          store_id?: string
          tenant_id?: string
          updated_at?: string
        }
        Relationships: []
      }
      goods_receipt_items: {
        Row: {
          created_at: string
          goods_receipt_id: string
          id: string
          line_total: number
          product_id: string
          purchase_order_item_id: string
          quantity_received: number
          tenant_id: string
          unit_cost: number
        }
        Insert: {
          created_at?: string
          goods_receipt_id: string
          id?: string
          line_total?: number
          product_id: string
          purchase_order_item_id: string
          quantity_received: number
          tenant_id: string
          unit_cost?: number
        }
        Update: {
          created_at?: string
          goods_receipt_id?: string
          id?: string
          line_total?: number
          product_id?: string
          purchase_order_item_id?: string
          quantity_received?: number
          tenant_id?: string
          unit_cost?: number
        }
        Relationships: [
          {
            foreignKeyName: "goods_receipt_items_goods_receipt_id_fkey"
            columns: ["goods_receipt_id"]
            isOneToOne: false
            referencedRelation: "goods_receipts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "goods_receipt_items_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "goods_receipt_items_purchase_order_item_id_fkey"
            columns: ["purchase_order_item_id"]
            isOneToOne: false
            referencedRelation: "purchase_order_items"
            referencedColumns: ["id"]
          },
        ]
      }
      goods_receipts: {
        Row: {
          created_at: string
          id: string
          notes: string | null
          purchase_order_id: string
          received_by: string | null
          received_date: string
          store_id: string
          supplier_id: string
          tenant_id: string
          warehouse_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          notes?: string | null
          purchase_order_id: string
          received_by?: string | null
          received_date?: string
          store_id: string
          supplier_id: string
          tenant_id: string
          warehouse_id: string
        }
        Update: {
          created_at?: string
          id?: string
          notes?: string | null
          purchase_order_id?: string
          received_by?: string | null
          received_date?: string
          store_id?: string
          supplier_id?: string
          tenant_id?: string
          warehouse_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "goods_receipts_purchase_order_id_fkey"
            columns: ["purchase_order_id"]
            isOneToOne: false
            referencedRelation: "purchase_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "goods_receipts_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "suppliers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "goods_receipts_warehouse_id_fkey"
            columns: ["warehouse_id"]
            isOneToOne: false
            referencedRelation: "warehouses"
            referencedColumns: ["id"]
          },
        ]
      }
      inventory: {
        Row: {
          average_cost: number
          created_at: string
          id: string
          last_movement_at: string | null
          maximum_stock_level: number | null
          minimum_stock_level: number
          product_id: string
          quantity_on_hand: number
          quantity_reserved: number
          store_id: string
          tenant_id: string
          updated_at: string
          warehouse_id: string
        }
        Insert: {
          average_cost?: number
          created_at?: string
          id?: string
          last_movement_at?: string | null
          maximum_stock_level?: number | null
          minimum_stock_level?: number
          product_id: string
          quantity_on_hand?: number
          quantity_reserved?: number
          store_id: string
          tenant_id: string
          updated_at?: string
          warehouse_id: string
        }
        Update: {
          average_cost?: number
          created_at?: string
          id?: string
          last_movement_at?: string | null
          maximum_stock_level?: number | null
          minimum_stock_level?: number
          product_id?: string
          quantity_on_hand?: number
          quantity_reserved?: number
          store_id?: string
          tenant_id?: string
          updated_at?: string
          warehouse_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "inventory_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "inventory_warehouse_id_fkey"
            columns: ["warehouse_id"]
            isOneToOne: false
            referencedRelation: "warehouses"
            referencedColumns: ["id"]
          },
        ]
      }
      inventory_transactions: {
        Row: {
          after_quantity: number
          before_quantity: number
          created_at: string
          id: string
          movement_type: string
          notes: string | null
          product_id: string
          quantity: number
          reference_id: string | null
          reference_type: string | null
          store_id: string | null
          tenant_id: string
          type: string
          unit_cost: number
          warehouse_id: string
        }
        Insert: {
          after_quantity?: number
          before_quantity?: number
          created_at?: string
          id?: string
          movement_type: string
          notes?: string | null
          product_id: string
          quantity: number
          reference_id?: string | null
          reference_type?: string | null
          store_id?: string | null
          tenant_id: string
          type?: string
          unit_cost?: number
          warehouse_id: string
        }
        Update: {
          after_quantity?: number
          before_quantity?: number
          created_at?: string
          id?: string
          movement_type?: string
          notes?: string | null
          product_id?: string
          quantity?: number
          reference_id?: string | null
          reference_type?: string | null
          store_id?: string | null
          tenant_id?: string
          type?: string
          unit_cost?: number
          warehouse_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "inventory_transactions_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "inventory_transactions_warehouse_id_fkey"
            columns: ["warehouse_id"]
            isOneToOne: false
            referencedRelation: "warehouses"
            referencedColumns: ["id"]
          },
        ]
      }
      learning_attendance_sessions: {
        Row: {
          attendance_date: string
          class_group_id: string
          created_at: string
          id: string
          notes: string | null
          organization_id: string
          status: string
          submitted_at: string | null
          taken_by: string
          tenant_id: string
          updated_at: string
        }
        Insert: {
          attendance_date: string
          class_group_id: string
          created_at?: string
          id?: string
          notes?: string | null
          organization_id: string
          status?: string
          submitted_at?: string | null
          taken_by: string
          tenant_id: string
          updated_at?: string
        }
        Update: {
          attendance_date?: string
          class_group_id?: string
          created_at?: string
          id?: string
          notes?: string | null
          organization_id?: string
          status?: string
          submitted_at?: string | null
          taken_by?: string
          tenant_id?: string
          updated_at?: string
        }
        Relationships: []
      }
      learning_attendance_records: {
        Row: {
          attendance_session_id: string
          attendance_status: string
          created_at: string
          id: string
          marked_at: string
          marked_by: string
          note: string | null
          organization_id: string
          student_user_id: string
          tenant_id: string
          updated_at: string
        }
        Insert: {
          attendance_session_id: string
          attendance_status: string
          created_at?: string
          id?: string
          marked_at?: string
          marked_by: string
          note?: string | null
          organization_id: string
          student_user_id: string
          tenant_id: string
          updated_at?: string
        }
        Update: {
          attendance_session_id?: string
          attendance_status?: string
          created_at?: string
          id?: string
          marked_at?: string
          marked_by?: string
          note?: string | null
          organization_id?: string
          student_user_id?: string
          tenant_id?: string
          updated_at?: string
        }
        Relationships: []
      }
      learning_teacher_leave_requests: {
        Row: {
          created_at: string
          end_date: string
          id: string
          leave_type: string
          organization_id: string
          reason: string
          review_note: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          start_date: string
          status: string
          teacher_user_id: string
          tenant_id: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          end_date: string
          id?: string
          leave_type: string
          organization_id: string
          reason: string
          review_note?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          start_date: string
          status?: string
          teacher_user_id: string
          tenant_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          end_date?: string
          id?: string
          leave_type?: string
          organization_id?: string
          reason?: string
          review_note?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          start_date?: string
          status?: string
          teacher_user_id?: string
          tenant_id?: string
          updated_at?: string
        }
        Relationships: []
      }
      learning_teacher_substitute_coverages: {
        Row: {
          absent_teacher_user_id: string
          assigned_at: string
          assigned_by: string
          class_group_id: string
          coverage_date: string
          created_at: string
          id: string
          leave_request_id: string
          notes: string | null
          organization_id: string
          status: string
          substitute_teacher_user_id: string
          tenant_id: string
          timetable_entry_id: string
          updated_at: string
        }
        Insert: {
          absent_teacher_user_id: string
          assigned_at?: string
          assigned_by: string
          class_group_id: string
          coverage_date: string
          created_at?: string
          id?: string
          leave_request_id: string
          notes?: string | null
          organization_id: string
          status?: string
          substitute_teacher_user_id: string
          tenant_id: string
          timetable_entry_id: string
          updated_at?: string
        }
        Update: {
          absent_teacher_user_id?: string
          assigned_at?: string
          assigned_by?: string
          class_group_id?: string
          coverage_date?: string
          created_at?: string
          id?: string
          leave_request_id?: string
          notes?: string | null
          organization_id?: string
          status?: string
          substitute_teacher_user_id?: string
          tenant_id?: string
          timetable_entry_id?: string
          updated_at?: string
        }
        Relationships: []
      }
      learning_academic_years: {
        Row: {
          code: string
          created_at: string
          curriculum_id: string | null
          ends_on: string
          id: string
          name: string
          organization_id: string
          starts_on: string
          status: string
          updated_at: string
        }
        Insert: {
          code: string
          created_at?: string
          curriculum_id?: string | null
          ends_on: string
          id?: string
          name: string
          organization_id: string
          starts_on: string
          status?: string
          updated_at?: string
        }
        Update: {
          code?: string
          created_at?: string
          curriculum_id?: string | null
          ends_on?: string
          id?: string
          name?: string
          organization_id?: string
          starts_on?: string
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "academic_year_curriculum_fk"
            columns: ["curriculum_id"]
            isOneToOne: false
            referencedRelation: "learning_curricula"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "academic_year_org_fk"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      learning_activity_events: {
        Row: {
          activity_type: string
          assessment_id: string | null
          assignment_id: string | null
          content_item_id: string | null
          id: string
          metadata: Json
          objective_id: string | null
          occurred_at: string
          organization_id: string | null
          session_id: string | null
          student_user_id: string
          tenant_id: string
        }
        Insert: {
          activity_type: string
          assessment_id?: string | null
          assignment_id?: string | null
          content_item_id?: string | null
          id?: string
          metadata?: Json
          objective_id?: string | null
          occurred_at?: string
          organization_id?: string | null
          session_id?: string | null
          student_user_id: string
          tenant_id: string
        }
        Update: {
          activity_type?: string
          assessment_id?: string | null
          assignment_id?: string | null
          content_item_id?: string | null
          id?: string
          metadata?: Json
          objective_id?: string | null
          occurred_at?: string
          organization_id?: string | null
          session_id?: string | null
          student_user_id?: string
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "learning_activity_events_assessment_id_fkey"
            columns: ["assessment_id"]
            isOneToOne: false
            referencedRelation: "learning_assessments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "learning_activity_events_assignment_id_fkey"
            columns: ["assignment_id"]
            isOneToOne: false
            referencedRelation: "learning_assignments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "learning_activity_events_content_item_id_fkey"
            columns: ["content_item_id"]
            isOneToOne: false
            referencedRelation: "learning_content_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "learning_activity_events_objective_id_fkey"
            columns: ["objective_id"]
            isOneToOne: false
            referencedRelation: "learning_objectives"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "learning_activity_events_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "learning_sessions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "learning_activity_events_tenant_id_organization_id_fkey"
            columns: ["tenant_id", "organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["tenant_id", "id"]
          },
          {
            foreignKeyName: "learning_activity_events_tenant_id_student_user_id_fkey"
            columns: ["tenant_id", "student_user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["tenant_id", "id"]
          },
        ]
      }
      learning_ai_generation_usage: {
        Row: {
          created_at: string
          id: string
          model: string
          organization_id: string
          tenant_id: string
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          model: string
          organization_id: string
          tenant_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          model?: string
          organization_id?: string
          tenant_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "learning_ai_generation_usage_tenant_organization_fk"
            columns: ["tenant_id", "organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["tenant_id", "id"]
          },
          {
            foreignKeyName: "learning_ai_generation_usage_tenant_user_fk"
            columns: ["tenant_id", "user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["tenant_id", "id"]
          },
          {
            foreignKeyName: "learning_ai_generation_usage_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      learning_student_ai_coach_usage: {
        Row: {
          created_at: string
          id: string
          model: string
          organization_id: string
          tenant_id: string
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          model: string
          organization_id: string
          tenant_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          model?: string
          organization_id?: string
          tenant_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "learning_student_ai_coach_usage_tenant_org_fk"
            columns: ["tenant_id", "organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["tenant_id", "id"]
          },
          {
            foreignKeyName: "learning_student_ai_coach_usage_tenant_user_fk"
            columns: ["tenant_id", "user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["tenant_id", "id"]
          },
          {
            foreignKeyName: "learning_student_ai_coach_usage_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      learning_assessment_questions: {
        Row: {
          assessment_id: string
          created_at: string
          id: string
          points: number
          question_version_id: string
          required: boolean
          sequence_no: number
        }
        Insert: {
          assessment_id: string
          created_at?: string
          id?: string
          points?: number
          question_version_id: string
          required?: boolean
          sequence_no: number
        }
        Update: {
          assessment_id?: string
          created_at?: string
          id?: string
          points?: number
          question_version_id?: string
          required?: boolean
          sequence_no?: number
        }
        Relationships: [
          {
            foreignKeyName: "learning_assessment_questions_assessment_id_fkey"
            columns: ["assessment_id"]
            isOneToOne: false
            referencedRelation: "learning_assessments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "learning_assessment_questions_question_version_id_fkey"
            columns: ["question_version_id"]
            isOneToOne: false
            referencedRelation: "learning_question_versions"
            referencedColumns: ["id"]
          },
        ]
      }
      learning_assessment_results: {
        Row: {
          attempt_id: string
          created_at: string
          evaluated_at: string
          id: string
          max_score: number | null
          organization_id: string | null
          passed: boolean | null
          percentage: number | null
          score: number | null
          student_user_id: string
          summary: Json
          updated_at: string
        }
        Insert: {
          attempt_id: string
          created_at?: string
          evaluated_at?: string
          id?: string
          max_score?: number | null
          organization_id?: string | null
          passed?: boolean | null
          percentage?: number | null
          score?: number | null
          student_user_id: string
          summary?: Json
          updated_at?: string
        }
        Update: {
          attempt_id?: string
          created_at?: string
          evaluated_at?: string
          id?: string
          max_score?: number | null
          organization_id?: string | null
          passed?: boolean | null
          percentage?: number | null
          score?: number | null
          student_user_id?: string
          summary?: Json
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "learning_assessment_results_attempt_id_fkey"
            columns: ["attempt_id"]
            isOneToOne: true
            referencedRelation: "learning_attempts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "learning_assessment_results_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "learning_assessment_results_student_user_id_fkey"
            columns: ["student_user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      learning_assessments: {
        Row: {
          assessment_type: string
          code: string
          created_at: string
          created_by: string
          curriculum_id: string | null
          description: string | null
          grade_level_id: string | null
          subject_id: string | null
          id: string
          language_code: string
          organization_id: string | null
          published_at: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          status: string
          title: string
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          assessment_type: string
          code: string
          created_at?: string
          created_by: string
          curriculum_id?: string | null
          description?: string | null
          grade_level_id?: string | null
          subject_id?: string | null
          id?: string
          language_code?: string
          organization_id?: string | null
          published_at?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
          title: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          assessment_type?: string
          code?: string
          created_at?: string
          created_by?: string
          curriculum_id?: string | null
          description?: string | null
          grade_level_id?: string | null
          subject_id?: string | null
          id?: string
          language_code?: string
          organization_id?: string | null
          published_at?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
          title?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "learning_assessments_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "learning_assessments_curriculum_id_fkey"
            columns: ["curriculum_id"]
            isOneToOne: false
            referencedRelation: "learning_curricula"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "learning_assessments_grade_curriculum_fk"
            columns: ["curriculum_id", "grade_level_id"]
            isOneToOne: false
            referencedRelation: "learning_grade_levels"
            referencedColumns: ["curriculum_id", "id"]
          },
          {
            foreignKeyName: "learning_assessments_curriculum_subject_fk"
            columns: ["curriculum_id", "subject_id"]
            isOneToOne: false
            referencedRelation: "learning_curriculum_subjects"
            referencedColumns: ["curriculum_id", "subject_id"]
          },
          {
            foreignKeyName: "learning_assessments_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "learning_assessments_reviewed_by_fkey"
            columns: ["reviewed_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "learning_assessments_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      learning_assignment_items: {
        Row: {
          assessment_id: string | null
          assignment_id: string
          content_item_id: string | null
          created_at: string
          id: string
          item_type: string
          organization_id: string
          required: boolean
          sequence_no: number
        }
        Insert: {
          assessment_id?: string | null
          assignment_id: string
          content_item_id?: string | null
          created_at?: string
          id?: string
          item_type: string
          organization_id: string
          required?: boolean
          sequence_no: number
        }
        Update: {
          assessment_id?: string | null
          assignment_id?: string
          content_item_id?: string | null
          created_at?: string
          id?: string
          item_type?: string
          organization_id?: string
          required?: boolean
          sequence_no?: number
        }
        Relationships: [
          {
            foreignKeyName: "learning_assignment_items_assessment_id_fkey"
            columns: ["assessment_id"]
            isOneToOne: false
            referencedRelation: "learning_assessments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "learning_assignment_items_content_item_id_fkey"
            columns: ["content_item_id"]
            isOneToOne: false
            referencedRelation: "learning_content_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "learning_assignment_items_organization_id_assignment_id_fkey"
            columns: ["organization_id", "assignment_id"]
            isOneToOne: false
            referencedRelation: "learning_assignments"
            referencedColumns: ["organization_id", "id"]
          },
        ]
      }
      learning_assignment_lifecycle_events: {
        Row: {
          action: string
          actor_user_id: string
          assignment_id: string
          created_at: string
          id: string
          metadata: Json
          organization_id: string
          parent_assignment_id: string | null
          target_student_user_id: string | null
        }
        Insert: {
          action: string
          actor_user_id: string
          assignment_id: string
          created_at?: string
          id?: string
          metadata?: Json
          organization_id: string
          parent_assignment_id?: string | null
          target_student_user_id?: string | null
        }
        Update: {
          action?: string
          actor_user_id?: string
          assignment_id?: string
          created_at?: string
          id?: string
          metadata?: Json
          organization_id?: string
          parent_assignment_id?: string | null
          target_student_user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "learning_assignment_lifecycle_event_target_student_user_id_fkey"
            columns: ["target_student_user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "learning_assignment_lifecycle_events_actor_user_id_fkey"
            columns: ["actor_user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "learning_assignment_lifecycle_events_assignment_id_fkey"
            columns: ["assignment_id"]
            isOneToOne: false
            referencedRelation: "learning_assignments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "learning_assignment_lifecycle_events_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "learning_assignment_lifecycle_events_parent_assignment_id_fkey"
            columns: ["parent_assignment_id"]
            isOneToOne: false
            referencedRelation: "learning_assignments"
            referencedColumns: ["id"]
          },
        ]
      }
      learning_assignment_progress: {
        Row: {
          assignment_id: string
          assignment_target_id: string
          completed_at: string | null
          created_at: string
          id: string
          last_activity_at: string | null
          organization_id: string
          started_at: string | null
          status: string
          student_user_id: string
          updated_at: string
        }
        Insert: {
          assignment_id: string
          assignment_target_id: string
          completed_at?: string | null
          created_at?: string
          id?: string
          last_activity_at?: string | null
          organization_id: string
          started_at?: string | null
          status?: string
          student_user_id: string
          updated_at?: string
        }
        Update: {
          assignment_id?: string
          assignment_target_id?: string
          completed_at?: string | null
          created_at?: string
          id?: string
          last_activity_at?: string | null
          organization_id?: string
          started_at?: string | null
          status?: string
          student_user_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "learning_assignment_progress_assignment_target_id_fkey"
            columns: ["assignment_target_id"]
            isOneToOne: false
            referencedRelation: "learning_assignment_targets"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "learning_assignment_progress_org_target_fk"
            columns: ["organization_id", "assignment_target_id"]
            isOneToOne: false
            referencedRelation: "learning_assignment_targets"
            referencedColumns: ["organization_id", "id"]
          },
          {
            foreignKeyName: "learning_assignment_progress_organization_id_assignment_id_fkey"
            columns: ["organization_id", "assignment_id"]
            isOneToOne: false
            referencedRelation: "learning_assignments"
            referencedColumns: ["organization_id", "id"]
          },
          {
            foreignKeyName: "learning_assignment_progress_student_user_id_fkey"
            columns: ["student_user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      learning_assignment_targets: {
        Row: {
          assignment_id: string
          class_group_id: string | null
          created_at: string
          due_at: string | null
          id: string
          organization_id: string
          status: string
          student_user_id: string | null
          target_type: string
          tenant_id: string
          updated_at: string
        }
        Insert: {
          assignment_id: string
          class_group_id?: string | null
          created_at?: string
          due_at?: string | null
          id?: string
          organization_id: string
          status?: string
          student_user_id?: string | null
          target_type: string
          tenant_id: string
          updated_at?: string
        }
        Update: {
          assignment_id?: string
          class_group_id?: string | null
          created_at?: string
          due_at?: string | null
          id?: string
          organization_id?: string
          status?: string
          student_user_id?: string | null
          target_type?: string
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "learning_assignment_targets_class_group_id_fkey"
            columns: ["class_group_id"]
            isOneToOne: false
            referencedRelation: "learning_class_groups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "learning_assignment_targets_org_class_fk"
            columns: ["organization_id", "class_group_id"]
            isOneToOne: false
            referencedRelation: "learning_class_groups"
            referencedColumns: ["organization_id", "id"]
          },
          {
            foreignKeyName: "learning_assignment_targets_organization_id_assignment_id_fkey"
            columns: ["organization_id", "assignment_id"]
            isOneToOne: false
            referencedRelation: "learning_assignments"
            referencedColumns: ["organization_id", "id"]
          },
          {
            foreignKeyName: "learning_assignment_targets_tenant_assignment_fk"
            columns: ["tenant_id", "assignment_id"]
            isOneToOne: false
            referencedRelation: "learning_assignments"
            referencedColumns: ["tenant_id", "id"]
          },
          {
            foreignKeyName: "learning_assignment_targets_tenant_student_fk"
            columns: ["tenant_id", "student_user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["tenant_id", "id"]
          },
        ]
      }
      learning_assignments: {
        Row: {
          available_from: string | null
          class_subject_id: string | null
          code: string
          created_at: string
          created_by: string
          description: string | null
          due_at: string | null
          id: string
          instructions: Json
          lifecycle_type: string
          max_attempts: number | null
          organization_id: string
          parent_assignment_id: string | null
          status: string
          tenant_id: string
          title: string
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          available_from?: string | null
          class_subject_id?: string | null
          code: string
          created_at?: string
          created_by: string
          description?: string | null
          due_at?: string | null
          id?: string
          instructions?: Json
          lifecycle_type?: string
          max_attempts?: number | null
          organization_id: string
          parent_assignment_id?: string | null
          status?: string
          tenant_id: string
          title: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          available_from?: string | null
          class_subject_id?: string | null
          code?: string
          created_at?: string
          created_by?: string
          description?: string | null
          due_at?: string | null
          id?: string
          instructions?: Json
          lifecycle_type?: string
          max_attempts?: number | null
          organization_id?: string
          parent_assignment_id?: string | null
          status?: string
          tenant_id?: string
          title?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "learning_assignments_organization_id_class_subject_id_fkey"
            columns: ["organization_id", "class_subject_id"]
            isOneToOne: false
            referencedRelation: "learning_class_subjects"
            referencedColumns: ["organization_id", "id"]
          },
          {
            foreignKeyName: "learning_assignments_parent_assignment_id_fkey"
            columns: ["parent_assignment_id"]
            isOneToOne: false
            referencedRelation: "learning_assignments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "learning_assignments_tenant_id_created_by_fkey"
            columns: ["tenant_id", "created_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["tenant_id", "id"]
          },
          {
            foreignKeyName: "learning_assignments_tenant_id_organization_id_fkey"
            columns: ["tenant_id", "organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["tenant_id", "id"]
          },
          {
            foreignKeyName: "learning_assignments_tenant_id_updated_by_fkey"
            columns: ["tenant_id", "updated_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["tenant_id", "id"]
          },
        ]
      }
      learning_attempt_answers: {
        Row: {
          answer: Json
          assessment_question_id: string
          attempt_id: string
          awarded_points: number | null
          created_at: string
          evaluated_at: string | null
          evaluation_status: string
          feedback: Json | null
          id: string
          is_correct: boolean | null
          updated_at: string
        }
        Insert: {
          answer?: Json
          assessment_question_id: string
          attempt_id: string
          awarded_points?: number | null
          created_at?: string
          evaluated_at?: string | null
          evaluation_status?: string
          feedback?: Json | null
          id?: string
          is_correct?: boolean | null
          updated_at?: string
        }
        Update: {
          answer?: Json
          assessment_question_id?: string
          attempt_id?: string
          awarded_points?: number | null
          created_at?: string
          evaluated_at?: string | null
          evaluation_status?: string
          feedback?: Json | null
          id?: string
          is_correct?: boolean | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "learning_attempt_answers_assessment_question_id_fkey"
            columns: ["assessment_question_id"]
            isOneToOne: false
            referencedRelation: "learning_assessment_questions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "learning_attempt_answers_attempt_id_fkey"
            columns: ["attempt_id"]
            isOneToOne: false
            referencedRelation: "learning_attempts"
            referencedColumns: ["id"]
          },
        ]
      }
      learning_attempts: {
        Row: {
          assessment_id: string
          attempt_number: number
          created_at: string
          id: string
          max_score: number | null
          organization_id: string | null
          percentage: number | null
          previous_attempt_id: string | null
          score: number | null
          started_at: string
          status: string
          student_user_id: string
          submitted_at: string | null
          tenant_id: string
          updated_at: string
        }
        Insert: {
          assessment_id: string
          attempt_number: number
          created_at?: string
          id?: string
          max_score?: number | null
          organization_id?: string | null
          percentage?: number | null
          previous_attempt_id?: string | null
          score?: number | null
          started_at?: string
          status?: string
          student_user_id: string
          submitted_at?: string | null
          tenant_id: string
          updated_at?: string
        }
        Update: {
          assessment_id?: string
          attempt_number?: number
          created_at?: string
          id?: string
          max_score?: number | null
          organization_id?: string | null
          percentage?: number | null
          previous_attempt_id?: string | null
          score?: number | null
          started_at?: string
          status?: string
          student_user_id?: string
          submitted_at?: string | null
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "learning_attempts_assessment_id_fkey"
            columns: ["assessment_id"]
            isOneToOne: false
            referencedRelation: "learning_assessments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "learning_attempts_previous_attempt_id_fkey"
            columns: ["previous_attempt_id"]
            isOneToOne: false
            referencedRelation: "learning_attempts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "learning_attempts_tenant_id_organization_id_fkey"
            columns: ["tenant_id", "organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["tenant_id", "id"]
          },
          {
            foreignKeyName: "learning_attempts_tenant_id_student_user_id_fkey"
            columns: ["tenant_id", "student_user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["tenant_id", "id"]
          },
        ]
      }
      learning_class_groups: {
        Row: {
          academic_year_id: string
          code: string
          created_at: string
          curriculum_id: string
          grade_level_id: string
          id: string
          name: string
          organization_id: string
          status: string
          updated_at: string
        }
        Insert: {
          academic_year_id: string
          code: string
          created_at?: string
          curriculum_id: string
          grade_level_id: string
          id?: string
          name: string
          organization_id: string
          status?: string
          updated_at?: string
        }
        Update: {
          academic_year_id?: string
          code?: string
          created_at?: string
          curriculum_id?: string
          grade_level_id?: string
          id?: string
          name?: string
          organization_id?: string
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "class_curriculum_fk"
            columns: ["curriculum_id", "grade_level_id"]
            isOneToOne: false
            referencedRelation: "learning_grade_levels"
            referencedColumns: ["curriculum_id", "id"]
          },
          {
            foreignKeyName: "class_grade_fk"
            columns: ["grade_level_id"]
            isOneToOne: false
            referencedRelation: "learning_grade_levels"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "class_year_org_fk"
            columns: ["organization_id", "academic_year_id"]
            isOneToOne: false
            referencedRelation: "learning_academic_years"
            referencedColumns: ["organization_id", "id"]
          },
        ]
      }
      learning_class_memberships: {
        Row: {
          class_group_id: string
          created_at: string
          id: string
          joined_at: string | null
          membership_type: string
          organization_id: string
          status: string
          tenant_id: string
          updated_at: string
          user_id: string
        }
        Insert: {
          class_group_id: string
          created_at?: string
          id?: string
          joined_at?: string | null
          membership_type: string
          organization_id: string
          status?: string
          tenant_id: string
          updated_at?: string
          user_id: string
        }
        Update: {
          class_group_id?: string
          created_at?: string
          id?: string
          joined_at?: string | null
          membership_type?: string
          organization_id?: string
          status?: string
          tenant_id?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "learning_class_memberships_organization_id_class_group_id_fkey"
            columns: ["organization_id", "class_group_id"]
            isOneToOne: false
            referencedRelation: "learning_class_groups"
            referencedColumns: ["organization_id", "id"]
          },
          {
            foreignKeyName: "learning_class_memberships_tenant_id_organization_id_fkey"
            columns: ["tenant_id", "organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["tenant_id", "id"]
          },
          {
            foreignKeyName: "learning_class_memberships_tenant_id_user_id_fkey"
            columns: ["tenant_id", "user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["tenant_id", "id"]
          },
        ]
      }
      learning_class_subjects: {
        Row: {
          class_group_id: string
          created_at: string
          grade_scale_id: string | null
          grading_method: string
          id: string
          organization_id: string
          status: string
          subject_id: string
          updated_at: string
        }
        Insert: {
          class_group_id: string
          created_at?: string
          grade_scale_id?: string | null
          grading_method?: string
          id?: string
          organization_id: string
          status?: string
          subject_id: string
          updated_at?: string
        }
        Update: {
          class_group_id?: string
          created_at?: string
          grade_scale_id?: string | null
          grading_method?: string
          id?: string
          organization_id?: string
          status?: string
          subject_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "class_subject_org_fk"
            columns: ["organization_id", "class_group_id"]
            isOneToOne: false
            referencedRelation: "learning_class_groups"
            referencedColumns: ["organization_id", "id"]
          },
          {
            foreignKeyName: "learning_class_subjects_grade_scale_id_fkey"
            columns: ["grade_scale_id"]
            isOneToOne: false
            referencedRelation: "learning_grade_scales"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "learning_class_subjects_subject_id_fkey"
            columns: ["subject_id"]
            isOneToOne: false
            referencedRelation: "learning_subjects"
            referencedColumns: ["id"]
          },
        ]
      }
      learning_content_items: {
        Row: {
          code: string
          content_type: string
          created_at: string
          created_by: string
          id: string
          language_code: string
          metadata: Json
          organization_id: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          status: string
          title: string
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          code: string
          content_type: string
          created_at?: string
          created_by: string
          id?: string
          language_code?: string
          metadata?: Json
          organization_id?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
          title: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          code?: string
          content_type?: string
          created_at?: string
          created_by?: string
          id?: string
          language_code?: string
          metadata?: Json
          organization_id?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
          title?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "learning_content_items_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "learning_content_items_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "learning_content_items_reviewed_by_fkey"
            columns: ["reviewed_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "learning_content_items_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      learning_content_objectives: {
        Row: {
          content_item_id: string
          created_at: string
          objective_id: string
          sequence_no: number
        }
        Insert: {
          content_item_id: string
          created_at?: string
          objective_id: string
          sequence_no?: number
        }
        Update: {
          content_item_id?: string
          created_at?: string
          objective_id?: string
          sequence_no?: number
        }
        Relationships: [
          {
            foreignKeyName: "learning_content_objectives_content_item_id_fkey"
            columns: ["content_item_id"]
            isOneToOne: false
            referencedRelation: "learning_content_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "learning_content_objectives_objective_id_fkey"
            columns: ["objective_id"]
            isOneToOne: false
            referencedRelation: "learning_objectives"
            referencedColumns: ["id"]
          },
        ]
      }
      learning_content_responses: {
        Row: {
          assignment_id: string
          content_item_id: string
          content_version_id: string | null
          created_at: string
          id: string
          max_score: number | null
          organization_id: string
          response_text: string
          score: number | null
          status: string
          student_user_id: string
          submitted_at: string | null
          teacher_feedback: string | null
          updated_at: string
        }
        Insert: {
          assignment_id: string
          content_item_id: string
          content_version_id?: string | null
          created_at?: string
          id?: string
          max_score?: number | null
          organization_id: string
          response_text?: string
          score?: number | null
          status?: string
          student_user_id: string
          submitted_at?: string | null
          teacher_feedback?: string | null
          updated_at?: string
        }
        Update: {
          assignment_id?: string
          content_item_id?: string
          content_version_id?: string | null
          created_at?: string
          id?: string
          max_score?: number | null
          organization_id?: string
          response_text?: string
          score?: number | null
          status?: string
          student_user_id?: string
          submitted_at?: string | null
          teacher_feedback?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "learning_content_responses_assignment_id_fkey"
            columns: ["assignment_id"]
            isOneToOne: false
            referencedRelation: "learning_assignments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "learning_content_responses_content_item_id_fkey"
            columns: ["content_item_id"]
            isOneToOne: false
            referencedRelation: "learning_content_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "learning_content_responses_content_version_id_fkey"
            columns: ["content_version_id"]
            isOneToOne: false
            referencedRelation: "learning_content_versions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "learning_content_responses_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "learning_content_responses_student_user_id_fkey"
            columns: ["student_user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      learning_content_versions: {
        Row: {
          body: Json
          change_summary: string | null
          content_item_id: string
          created_at: string
          created_by: string
          id: string
          published_at: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          status: string
          updated_at: string
          version_no: number
        }
        Insert: {
          body?: Json
          change_summary?: string | null
          content_item_id: string
          created_at?: string
          created_by: string
          id?: string
          published_at?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
          updated_at?: string
          version_no: number
        }
        Update: {
          body?: Json
          change_summary?: string | null
          content_item_id?: string
          created_at?: string
          created_by?: string
          id?: string
          published_at?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
          updated_at?: string
          version_no?: number
        }
        Relationships: [
          {
            foreignKeyName: "learning_content_versions_content_item_id_fkey"
            columns: ["content_item_id"]
            isOneToOne: false
            referencedRelation: "learning_content_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "learning_content_versions_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "learning_content_versions_reviewed_by_fkey"
            columns: ["reviewed_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      learning_countries: {
        Row: {
          code: string
          created_at: string
          id: string
          name: string
          native_name: string | null
          status: string
          updated_at: string
        }
        Insert: {
          code: string
          created_at?: string
          id?: string
          name: string
          native_name?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          code?: string
          created_at?: string
          id?: string
          name?: string
          native_name?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: []
      }
      learning_curricula: {
        Row: {
          code: string
          created_at: string
          description: string | null
          education_system_id: string
          id: string
          name: string
          status: string
          updated_at: string
          version: string | null
        }
        Insert: {
          code: string
          created_at?: string
          description?: string | null
          education_system_id: string
          id?: string
          name: string
          status?: string
          updated_at?: string
          version?: string | null
        }
        Update: {
          code?: string
          created_at?: string
          description?: string | null
          education_system_id?: string
          id?: string
          name?: string
          status?: string
          updated_at?: string
          version?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "learning_curricula_education_system_id_fkey"
            columns: ["education_system_id"]
            isOneToOne: false
            referencedRelation: "learning_education_systems"
            referencedColumns: ["id"]
          },
        ]
      }
      learning_curriculum_subjects: {
        Row: {
          code: string | null
          created_at: string
          curriculum_id: string
          id: string
          name: string | null
          status: string
          subject_id: string
          updated_at: string
        }
        Insert: {
          code?: string | null
          created_at?: string
          curriculum_id: string
          id?: string
          name?: string | null
          status?: string
          subject_id: string
          updated_at?: string
        }
        Update: {
          code?: string | null
          created_at?: string
          curriculum_id?: string
          id?: string
          name?: string | null
          status?: string
          subject_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "curriculum_subject_curriculum_fk"
            columns: ["curriculum_id"]
            isOneToOne: false
            referencedRelation: "learning_curricula"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "learning_curriculum_subjects_subject_id_fkey"
            columns: ["subject_id"]
            isOneToOne: false
            referencedRelation: "learning_subjects"
            referencedColumns: ["id"]
          },
        ]
      }
      learning_education_systems: {
        Row: {
          code: string
          country_id: string
          created_at: string
          description: string | null
          id: string
          name: string
          status: string
          updated_at: string
        }
        Insert: {
          code: string
          country_id: string
          created_at?: string
          description?: string | null
          id?: string
          name: string
          status?: string
          updated_at?: string
        }
        Update: {
          code?: string
          country_id?: string
          created_at?: string
          description?: string | null
          id?: string
          name?: string
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "learning_education_systems_country_id_fkey"
            columns: ["country_id"]
            isOneToOne: false
            referencedRelation: "learning_countries"
            referencedColumns: ["id"]
          },
        ]
      }
      learning_grade_levels: {
        Row: {
          code: string
          created_at: string
          curriculum_id: string
          description: string | null
          id: string
          name: string
          sequence_no: number
          status: string
          updated_at: string
        }
        Insert: {
          code: string
          created_at?: string
          curriculum_id: string
          description?: string | null
          id?: string
          name: string
          sequence_no: number
          status?: string
          updated_at?: string
        }
        Update: {
          code?: string
          created_at?: string
          curriculum_id?: string
          description?: string | null
          id?: string
          name?: string
          sequence_no?: number
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "grade_curriculum_fk"
            columns: ["curriculum_id"]
            isOneToOne: false
            referencedRelation: "learning_curricula"
            referencedColumns: ["id"]
          },
        ]
      }
      learning_grade_scale_rules: {
        Row: {
          created_at: string
          grade: number
          grade_scale_id: string
          id: string
          label: string
          max_percentage: number
          min_percentage: number
          sequence_no: number
        }
        Insert: {
          created_at?: string
          grade: number
          grade_scale_id: string
          id?: string
          label: string
          max_percentage: number
          min_percentage: number
          sequence_no?: number
        }
        Update: {
          created_at?: string
          grade?: number
          grade_scale_id?: string
          id?: string
          label?: string
          max_percentage?: number
          min_percentage?: number
          sequence_no?: number
        }
        Relationships: [
          {
            foreignKeyName: "learning_grade_scale_rules_grade_scale_id_fkey"
            columns: ["grade_scale_id"]
            isOneToOne: false
            referencedRelation: "learning_grade_scales"
            referencedColumns: ["id"]
          },
        ]
      }
      learning_grade_scales: {
        Row: {
          code: string
          created_at: string
          id: string
          name: string
          organization_id: string
          status: string
          updated_at: string
        }
        Insert: {
          code: string
          created_at?: string
          id?: string
          name: string
          organization_id: string
          status?: string
          updated_at?: string
        }
        Update: {
          code?: string
          created_at?: string
          id?: string
          name?: string
          organization_id?: string
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "learning_grade_scales_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      learning_gradebook_audit_log: {
        Row: {
          action: string
          after_data: Json
          before_data: Json
          changed_at: string
          changed_by: string
          class_subject_id: string
          gradebook_entry_id: string | null
          id: string
          organization_id: string
          reason: string | null
          student_user_id: string
          term_grade_id: string | null
          term_id: string
        }
        Insert: {
          action: string
          after_data?: Json
          before_data?: Json
          changed_at?: string
          changed_by: string
          class_subject_id: string
          gradebook_entry_id?: string | null
          id?: string
          organization_id: string
          reason?: string | null
          student_user_id: string
          term_grade_id?: string | null
          term_id: string
        }
        Update: {
          action?: string
          after_data?: Json
          before_data?: Json
          changed_at?: string
          changed_by?: string
          class_subject_id?: string
          gradebook_entry_id?: string | null
          id?: string
          organization_id?: string
          reason?: string | null
          student_user_id?: string
          term_grade_id?: string | null
          term_id?: string
        }
        Relationships: []
      }
      learning_gradebook_categories: {
        Row: {
          code: string
          created_at: string
          default_weight: number
          description: string | null
          id: string
          name: string
          organization_id: string
          status: string
          updated_at: string
        }
        Insert: {
          code: string
          created_at?: string
          default_weight?: number
          description?: string | null
          id?: string
          name: string
          organization_id: string
          status?: string
          updated_at?: string
        }
        Update: {
          code?: string
          created_at?: string
          default_weight?: number
          description?: string | null
          id?: string
          name?: string
          organization_id?: string
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "learning_gradebook_categories_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      learning_gradebook_entries: {
        Row: {
          assessment_id: string | null
          assessment_result_id: string | null
          assignment_id: string | null
          attempt_id: string | null
          category_id: string | null
          class_group_id: string
          class_subject_id: string
          comment: string | null
          created_at: string
          created_by: string
          description: string | null
          id: string
          included_in_grade: boolean
          late: boolean
          max_score: number
          notes: Json
          objective_id: string | null
          organization_id: string
          percentage: number | null
          record_type: string
          recorded_at: string
          score: number
          source_type: string
          status: string
          student_user_id: string
          tenant_id: string
          term_id: string
          title: string
          topic_id: string | null
          updated_at: string
          updated_by: string | null
          weight: number
        }
        Insert: {
          assessment_id?: string | null
          assessment_result_id?: string | null
          assignment_id?: string | null
          attempt_id?: string | null
          category_id?: string | null
          class_group_id: string
          class_subject_id: string
          comment?: string | null
          created_at?: string
          created_by: string
          description?: string | null
          id?: string
          included_in_grade?: boolean
          late?: boolean
          max_score: number
          notes?: Json
          objective_id?: string | null
          organization_id: string
          percentage?: number | null
          record_type: string
          recorded_at?: string
          score: number
          source_type: string
          status?: string
          student_user_id: string
          tenant_id: string
          term_id: string
          title: string
          topic_id?: string | null
          updated_at?: string
          updated_by?: string | null
          weight?: number
        }
        Update: {
          assessment_id?: string | null
          assessment_result_id?: string | null
          assignment_id?: string | null
          attempt_id?: string | null
          category_id?: string | null
          class_group_id?: string
          class_subject_id?: string
          comment?: string | null
          created_at?: string
          created_by?: string
          description?: string | null
          id?: string
          included_in_grade?: boolean
          late?: boolean
          max_score?: number
          notes?: Json
          objective_id?: string | null
          organization_id?: string
          percentage?: number | null
          record_type?: string
          recorded_at?: string
          score?: number
          source_type?: string
          status?: string
          student_user_id?: string
          tenant_id?: string
          term_id?: string
          title?: string
          topic_id?: string | null
          updated_at?: string
          updated_by?: string | null
          weight?: number
        }
        Relationships: [
          {
            foreignKeyName: "gradebook_entry_class_subject_group_fk"
            columns: ["organization_id", "class_group_id", "class_subject_id"]
            isOneToOne: false
            referencedRelation: "learning_class_subjects"
            referencedColumns: ["organization_id", "class_group_id", "id"]
          },
          {
            foreignKeyName: "gradebook_entry_creator_fk"
            columns: ["tenant_id", "created_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["tenant_id", "id"]
          },
          {
            foreignKeyName: "gradebook_entry_org_category_fk"
            columns: ["organization_id", "category_id"]
            isOneToOne: false
            referencedRelation: "learning_gradebook_categories"
            referencedColumns: ["organization_id", "id"]
          },
          {
            foreignKeyName: "gradebook_entry_org_class_fk"
            columns: ["organization_id", "class_group_id"]
            isOneToOne: false
            referencedRelation: "learning_class_groups"
            referencedColumns: ["organization_id", "id"]
          },
          {
            foreignKeyName: "gradebook_entry_org_term_fk"
            columns: ["organization_id", "term_id"]
            isOneToOne: false
            referencedRelation: "learning_terms"
            referencedColumns: ["organization_id", "id"]
          },
          {
            foreignKeyName: "gradebook_entry_updater_fk"
            columns: ["tenant_id", "updated_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["tenant_id", "id"]
          },
          {
            foreignKeyName: "learning_gradebook_entries_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      learning_mastery_events: {
        Row: {
          attempt_id: string | null
          created_at: string
          evidence: Json
          id: string
          new_score: number
          objective_id: string
          organization_id: string | null
          previous_score: number | null
          student_user_id: string
          tenant_id: string
        }
        Insert: {
          attempt_id?: string | null
          created_at?: string
          evidence?: Json
          id?: string
          new_score: number
          objective_id: string
          organization_id?: string | null
          previous_score?: number | null
          student_user_id: string
          tenant_id: string
        }
        Update: {
          attempt_id?: string | null
          created_at?: string
          evidence?: Json
          id?: string
          new_score?: number
          objective_id?: string
          organization_id?: string | null
          previous_score?: number | null
          student_user_id?: string
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "learning_mastery_events_attempt_id_fkey"
            columns: ["attempt_id"]
            isOneToOne: false
            referencedRelation: "learning_attempts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "learning_mastery_events_objective_id_fkey"
            columns: ["objective_id"]
            isOneToOne: false
            referencedRelation: "learning_objectives"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "learning_mastery_events_tenant_id_organization_id_fkey"
            columns: ["tenant_id", "organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["tenant_id", "id"]
          },
          {
            foreignKeyName: "learning_mastery_events_tenant_id_student_user_id_fkey"
            columns: ["tenant_id", "student_user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["tenant_id", "id"]
          },
        ]
      }
      learning_objective_alignments: {
        Row: {
          created_at: string
          curriculum_id: string
          grade_level_id: string
          id: string
          notes: string | null
          objective_id: string
          required: boolean
          sequence_no: number
          updated_at: string
        }
        Insert: {
          created_at?: string
          curriculum_id: string
          grade_level_id: string
          id?: string
          notes?: string | null
          objective_id: string
          required?: boolean
          sequence_no?: number
          updated_at?: string
        }
        Update: {
          created_at?: string
          curriculum_id?: string
          grade_level_id?: string
          id?: string
          notes?: string | null
          objective_id?: string
          required?: boolean
          sequence_no?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "learning_objective_alignments_curriculum_id_fkey"
            columns: ["curriculum_id"]
            isOneToOne: false
            referencedRelation: "learning_curricula"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "learning_objective_alignments_curriculum_id_grade_level_id_fkey"
            columns: ["curriculum_id", "grade_level_id"]
            isOneToOne: false
            referencedRelation: "learning_grade_levels"
            referencedColumns: ["curriculum_id", "id"]
          },
          {
            foreignKeyName: "learning_objective_alignments_objective_id_fkey"
            columns: ["objective_id"]
            isOneToOne: false
            referencedRelation: "learning_objectives"
            referencedColumns: ["id"]
          },
        ]
      }
      learning_objective_prerequisites: {
        Row: {
          created_at: string
          objective_id: string
          prerequisite_objective_id: string
        }
        Insert: {
          created_at?: string
          objective_id: string
          prerequisite_objective_id: string
        }
        Update: {
          created_at?: string
          objective_id?: string
          prerequisite_objective_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "learning_objective_prerequisites_objective_id_fkey"
            columns: ["objective_id"]
            isOneToOne: false
            referencedRelation: "learning_objectives"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "learning_objective_prerequisites_prerequisite_objective_id_fkey"
            columns: ["prerequisite_objective_id"]
            isOneToOne: false
            referencedRelation: "learning_objectives"
            referencedColumns: ["id"]
          },
        ]
      }
      learning_objectives: {
        Row: {
          code: string
          created_at: string
          description: string | null
          id: string
          name: string
          sequence_no: number
          status: string
          topic_id: string
          updated_at: string
        }
        Insert: {
          code: string
          created_at?: string
          description?: string | null
          id?: string
          name: string
          sequence_no?: number
          status?: string
          topic_id: string
          updated_at?: string
        }
        Update: {
          code?: string
          created_at?: string
          description?: string | null
          id?: string
          name?: string
          sequence_no?: number
          status?: string
          topic_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "learning_objectives_topic_id_fkey"
            columns: ["topic_id"]
            isOneToOne: false
            referencedRelation: "learning_topics"
            referencedColumns: ["id"]
          },
        ]
      }
      learning_parent_invitations: {
        Row: {
          accepted_at: string | null
          accepted_by: string | null
          expires_at: string
          id: string
          invited_at: string
          invited_by: string
          organization_id: string
          parent_email: string
          parent_name: string | null
          relationship: string
          status: string
          student_user_id: string
          updated_at: string
        }
        Insert: {
          accepted_at?: string | null
          accepted_by?: string | null
          expires_at?: string
          id?: string
          invited_at?: string
          invited_by: string
          organization_id: string
          parent_email: string
          parent_name?: string | null
          relationship?: string
          status?: string
          student_user_id: string
          updated_at?: string
        }
        Update: {
          accepted_at?: string | null
          accepted_by?: string | null
          expires_at?: string
          id?: string
          invited_at?: string
          invited_by?: string
          organization_id?: string
          parent_email?: string
          parent_name?: string | null
          relationship?: string
          status?: string
          student_user_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "learning_parent_invitations_accepted_by_fkey"
            columns: ["accepted_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "learning_parent_invitations_invited_by_fkey"
            columns: ["invited_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "learning_parent_invitations_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "learning_parent_invitations_student_user_id_fkey"
            columns: ["student_user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      learning_parent_student_links: {
        Row: {
          created_at: string
          created_by: string
          id: string
          organization_id: string
          parent_user_id: string
          relationship: string
          status: string
          student_user_id: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          created_by: string
          id?: string
          organization_id: string
          parent_user_id: string
          relationship?: string
          status?: string
          student_user_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string
          id?: string
          organization_id?: string
          parent_user_id?: string
          relationship?: string
          status?: string
          student_user_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "learning_parent_student_links_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "learning_parent_student_links_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "learning_parent_student_links_parent_user_id_fkey"
            columns: ["parent_user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "learning_parent_student_links_student_user_id_fkey"
            columns: ["student_user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      learning_student_invitations: {
        Row: {
          accepted_at: string | null
          accepted_by: string | null
          class_group_id: string
          email_sent_at: string | null
          expires_at: string
          id: string
          invited_at: string
          invited_by: string
          organization_id: string
          status: string
          student_email: string
          student_name: string
          tenant_id: string
          updated_at: string
        }
        Insert: {
          accepted_at?: string | null
          accepted_by?: string | null
          class_group_id: string
          email_sent_at?: string | null
          expires_at?: string
          id?: string
          invited_at?: string
          invited_by: string
          organization_id: string
          status?: string
          student_email: string
          student_name: string
          tenant_id: string
          updated_at?: string
        }
        Update: {
          accepted_at?: string | null
          accepted_by?: string | null
          class_group_id?: string
          email_sent_at?: string | null
          expires_at?: string
          id?: string
          invited_at?: string
          invited_by?: string
          organization_id?: string
          status?: string
          student_email?: string
          student_name?: string
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "learning_student_invitations_organization_id_class_group_id_fkey"
            columns: ["organization_id", "class_group_id"]
            isOneToOne: false
            referencedRelation: "learning_class_groups"
            referencedColumns: ["organization_id", "id"]
          },
          {
            foreignKeyName: "learning_student_invitations_tenant_id_accepted_by_fkey"
            columns: ["tenant_id", "accepted_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["tenant_id", "id"]
          },
          {
            foreignKeyName: "learning_student_invitations_tenant_id_invited_by_fkey"
            columns: ["tenant_id", "invited_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["tenant_id", "id"]
          },
          {
            foreignKeyName: "learning_student_invitations_tenant_id_organization_id_fkey"
            columns: ["tenant_id", "organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["tenant_id", "id"]
          },
        ]
      }
      learning_question_evaluation_keys: {
        Row: {
          created_at: string
          evaluation_key: Json
          question_version_id: string
          scoring_rules: Json
          updated_at: string
        }
        Insert: {
          created_at?: string
          evaluation_key?: Json
          question_version_id: string
          scoring_rules?: Json
          updated_at?: string
        }
        Update: {
          created_at?: string
          evaluation_key?: Json
          question_version_id?: string
          scoring_rules?: Json
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "learning_question_evaluation_keys_question_version_id_fkey"
            columns: ["question_version_id"]
            isOneToOne: true
            referencedRelation: "learning_question_versions"
            referencedColumns: ["id"]
          },
        ]
      }
      learning_question_objectives: {
        Row: {
          created_at: string
          objective_id: string
          question_version_id: string
          weight: number
        }
        Insert: {
          created_at?: string
          objective_id: string
          question_version_id: string
          weight?: number
        }
        Update: {
          created_at?: string
          objective_id?: string
          question_version_id?: string
          weight?: number
        }
        Relationships: [
          {
            foreignKeyName: "learning_question_objectives_objective_id_fkey"
            columns: ["objective_id"]
            isOneToOne: false
            referencedRelation: "learning_objectives"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "learning_question_objectives_question_version_id_fkey"
            columns: ["question_version_id"]
            isOneToOne: false
            referencedRelation: "learning_question_versions"
            referencedColumns: ["id"]
          },
        ]
      }
      learning_question_versions: {
        Row: {
          configuration: Json
          created_at: string
          created_by: string
          curriculum_id: string | null
          grade_level_id: string | null
          subject_id: string | null
          explanation: Json | null
          id: string
          prompt: Json
          published_at: string | null
          question_id: string
          reviewed_at: string | null
          reviewed_by: string | null
          updated_at: string
          version_no: number
        }
        Insert: {
          configuration?: Json
          created_at?: string
          created_by: string
          curriculum_id?: string | null
          grade_level_id?: string | null
          subject_id?: string | null
          explanation?: Json | null
          id?: string
          prompt?: Json
          published_at?: string | null
          question_id: string
          reviewed_at?: string | null
          reviewed_by?: string | null
          updated_at?: string
          version_no: number
        }
        Update: {
          configuration?: Json
          created_at?: string
          created_by?: string
          curriculum_id?: string | null
          grade_level_id?: string | null
          subject_id?: string | null
          explanation?: Json | null
          id?: string
          prompt?: Json
          published_at?: string | null
          question_id?: string
          reviewed_at?: string | null
          reviewed_by?: string | null
          updated_at?: string
          version_no?: number
        }
        Relationships: [
          {
            foreignKeyName: "learning_question_versions_curriculum_grade_fk"
            columns: ["curriculum_id", "grade_level_id"]
            isOneToOne: false
            referencedRelation: "learning_grade_levels"
            referencedColumns: ["curriculum_id", "id"]
          },
          {
            foreignKeyName: "learning_question_versions_curriculum_subject_fk"
            columns: ["curriculum_id", "subject_id"]
            isOneToOne: false
            referencedRelation: "learning_curriculum_subjects"
            referencedColumns: ["curriculum_id", "subject_id"]
          },
          {
            foreignKeyName: "learning_question_versions_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "learning_question_versions_question_id_fkey"
            columns: ["question_id"]
            isOneToOne: false
            referencedRelation: "learning_questions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "learning_question_versions_reviewed_by_fkey"
            columns: ["reviewed_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      learning_questions: {
        Row: {
          code: string
          created_at: string
          created_by: string
          id: string
          language_code: string
          organization_id: string | null
          question_type: string
          reviewed_at: string | null
          reviewed_by: string | null
          status: string
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          code: string
          created_at?: string
          created_by: string
          id?: string
          language_code?: string
          organization_id?: string | null
          question_type: string
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          code?: string
          created_at?: string
          created_by?: string
          id?: string
          language_code?: string
          organization_id?: string | null
          question_type?: string
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "learning_questions_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "learning_questions_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "learning_questions_reviewed_by_fkey"
            columns: ["reviewed_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "learning_questions_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      learning_recommendations: {
        Row: {
          assessment_id: string | null
          completed_at: string | null
          content_item_id: string | null
          created_at: string
          expires_at: string | null
          generated_at: string
          id: string
          objective_id: string | null
          organization_id: string | null
          priority: number
          reason: Json
          recommendation_type: string
          status: string
          student_user_id: string
          tenant_id: string
          updated_at: string
        }
        Insert: {
          assessment_id?: string | null
          completed_at?: string | null
          content_item_id?: string | null
          created_at?: string
          expires_at?: string | null
          generated_at?: string
          id?: string
          objective_id?: string | null
          organization_id?: string | null
          priority?: number
          reason?: Json
          recommendation_type: string
          status?: string
          student_user_id: string
          tenant_id: string
          updated_at?: string
        }
        Update: {
          assessment_id?: string | null
          completed_at?: string | null
          content_item_id?: string | null
          created_at?: string
          expires_at?: string | null
          generated_at?: string
          id?: string
          objective_id?: string | null
          organization_id?: string | null
          priority?: number
          reason?: Json
          recommendation_type?: string
          status?: string
          student_user_id?: string
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "learning_recommendations_assessment_id_fkey"
            columns: ["assessment_id"]
            isOneToOne: false
            referencedRelation: "learning_assessments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "learning_recommendations_content_item_id_fkey"
            columns: ["content_item_id"]
            isOneToOne: false
            referencedRelation: "learning_content_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "learning_recommendations_objective_id_fkey"
            columns: ["objective_id"]
            isOneToOne: false
            referencedRelation: "learning_objectives"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "learning_recommendations_tenant_id_organization_id_fkey"
            columns: ["tenant_id", "organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["tenant_id", "id"]
          },
          {
            foreignKeyName: "learning_recommendations_tenant_id_student_user_id_fkey"
            columns: ["tenant_id", "student_user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["tenant_id", "id"]
          },
        ]
      }
      learning_reward_ledger: {
        Row: {
          class_group_id: string | null
          created_at: string
          event_type: string
          id: string
          metadata: Json
          occurred_at: string
          organization_id: string | null
          source_id: string
          source_type: string
          student_user_id: string
          tenant_id: string
          xp_delta: number
        }
        Insert: {
          class_group_id?: string | null
          created_at?: string
          event_type: string
          id?: string
          metadata?: Json
          occurred_at?: string
          organization_id?: string | null
          source_id: string
          source_type: string
          student_user_id: string
          tenant_id: string
          xp_delta: number
        }
        Update: {
          class_group_id?: string | null
          created_at?: string
          event_type?: string
          id?: string
          metadata?: Json
          occurred_at?: string
          organization_id?: string | null
          source_id?: string
          source_type?: string
          student_user_id?: string
          tenant_id?: string
          xp_delta?: number
        }
        Relationships: [
          {
            foreignKeyName: "learning_reward_ledger_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "learning_reward_ledger_tenant_id_organization_id_fkey"
            columns: ["tenant_id", "organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["tenant_id", "id"]
          },
          {
            foreignKeyName: "learning_reward_ledger_organization_class_group_fkey"
            columns: ["organization_id", "class_group_id"]
            isOneToOne: false
            referencedRelation: "learning_class_groups"
            referencedColumns: ["organization_id", "id"]
          },
          {
            foreignKeyName: "learning_reward_ledger_tenant_id_student_user_id_fkey"
            columns: ["tenant_id", "student_user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["tenant_id", "id"]
          },
        ]
      }
      learning_badge_awards: {
        Row: {
          awarded_at: string
          badge_code: string
          badge_title: string
          created_at: string
          description: string
          evidence_count: number
          id: string
          rule_version: number
          student_user_id: string
          tenant_id: string
          updated_at: string
        }
        Insert: {
          awarded_at?: string
          badge_code: string
          badge_title: string
          created_at?: string
          description: string
          evidence_count?: number
          id?: string
          rule_version?: number
          student_user_id: string
          tenant_id: string
          updated_at?: string
        }
        Update: {
          awarded_at?: string
          badge_code?: string
          badge_title?: string
          created_at?: string
          description?: string
          evidence_count?: number
          id?: string
          rule_version?: number
          student_user_id?: string
          tenant_id?: string
          updated_at?: string
        }
        Relationships: []
      }
      learning_class_challenges: {
        Row: { id: string; tenant_id: string; organization_id: string; class_group_id: string; title: string; description: string; target_type: string; target_value: number; bonus_xp: number; starts_at: string; ends_at: string; status: string; created_by: string; created_at: string; updated_at: string }
        Insert: { id?: string; tenant_id: string; organization_id: string; class_group_id: string; title: string; description?: string; target_type: string; target_value: number; bonus_xp?: number; starts_at?: string; ends_at: string; status?: string; created_by: string; created_at?: string; updated_at?: string }
        Update: { title?: string; description?: string; target_type?: string; target_value?: number; bonus_xp?: number; starts_at?: string; ends_at?: string; status?: string; updated_at?: string }
        Relationships: []
      }
      learning_reward_shop_items: {
        Row: { id: string; tenant_id: string; organization_id: string; class_group_id: string; name: string; description: string; cost_xp: number; quantity_remaining: number | null; status: string; created_by: string; created_at: string; updated_at: string }
        Insert: { id?: string; tenant_id: string; organization_id: string; class_group_id: string; name: string; description?: string; cost_xp: number; quantity_remaining?: number | null; status?: string; created_by: string; created_at?: string; updated_at?: string }
        Update: { name?: string; description?: string; cost_xp?: number; quantity_remaining?: number | null; status?: string; updated_at?: string }
        Relationships: []
      }
      learning_reward_redemptions: {
        Row: { id: string; tenant_id: string; organization_id: string; class_group_id: string; item_id: string; student_user_id: string; cost_xp: number; status: string; requested_at: string; reviewed_by: string | null; reviewed_at: string | null; review_note: string | null }
        Insert: { id?: string; tenant_id: string; organization_id: string; class_group_id: string; item_id: string; student_user_id: string; cost_xp: number; status?: string; requested_at?: string; reviewed_by?: string | null; reviewed_at?: string | null; review_note?: string | null }
        Update: { status?: string; reviewed_by?: string | null; reviewed_at?: string | null; review_note?: string | null }
        Relationships: []
      }
      learning_reward_notifications: {
        Row: { id: string; tenant_id: string; organization_id: string | null; student_user_id: string; reward_ledger_id: string; title: string; message: string; created_at: string; read_at: string | null }
        Insert: { id?: string; tenant_id: string; organization_id?: string | null; student_user_id: string; reward_ledger_id: string; title: string; message: string; created_at?: string; read_at?: string | null }
        Update: { read_at?: string | null }
        Relationships: []
      }
      learning_live_game_sessions: {
        Row: { assessment_id: string; class_group_id: string; created_at: string; current_question_index: number; ended_at: string | null; host_user_id: string; id: string; join_code: string; organization_id: string; question_deadline_at: string | null; settings: Json; started_at: string | null; status: string; tenant_id: string; updated_at: string }
        Insert: { assessment_id: string; class_group_id: string; created_at?: string; current_question_index?: number; ended_at?: string | null; host_user_id: string; id?: string; join_code: string; organization_id: string; question_deadline_at?: string | null; settings?: Json; started_at?: string | null; status?: string; tenant_id: string; updated_at?: string }
        Update: { assessment_id?: string; class_group_id?: string; created_at?: string; current_question_index?: number; ended_at?: string | null; host_user_id?: string; id?: string; join_code?: string; organization_id?: string; question_deadline_at?: string | null; settings?: Json; started_at?: string | null; status?: string; tenant_id?: string; updated_at?: string }
        Relationships: []
      }
      learning_live_game_players: {
        Row: { display_name: string; id: string; joined_at: string; last_seen_at: string; organization_id: string; score: number; session_id: string; status: string; student_user_id: string; tenant_id: string }
        Insert: { display_name: string; id?: string; joined_at?: string; last_seen_at?: string; organization_id: string; score?: number; session_id: string; status?: string; student_user_id: string; tenant_id: string }
        Update: { display_name?: string; id?: string; joined_at?: string; last_seen_at?: string; organization_id?: string; score?: number; session_id?: string; status?: string; student_user_id?: string; tenant_id?: string }
        Relationships: []
      }
      learning_live_game_answers: {
        Row: { answer: Json; assessment_question_id: string; id: string; is_correct: boolean; organization_id: string; player_id: string; points_awarded: number; response_time_ms: number | null; session_id: string; submitted_at: string; tenant_id: string }
        Insert: { answer: Json; assessment_question_id: string; id?: string; is_correct: boolean; organization_id: string; player_id: string; points_awarded?: number; response_time_ms?: number | null; session_id: string; submitted_at?: string; tenant_id: string }
        Update: { answer?: Json; assessment_question_id?: string; id?: string; is_correct?: boolean; organization_id?: string; player_id?: string; points_awarded?: number; response_time_ms?: number | null; session_id?: string; submitted_at?: string; tenant_id?: string }
        Relationships: []
      }
      learning_sessions: {
        Row: {
          context_id: string | null
          context_type: string
          created_at: string
          ended_at: string | null
          id: string
          metadata: Json
          organization_id: string | null
          started_at: string
          student_user_id: string
          tenant_id: string
        }
        Insert: {
          context_id?: string | null
          context_type: string
          created_at?: string
          ended_at?: string | null
          id?: string
          metadata?: Json
          organization_id?: string | null
          started_at?: string
          student_user_id: string
          tenant_id: string
        }
        Update: {
          context_id?: string | null
          context_type?: string
          created_at?: string
          ended_at?: string | null
          id?: string
          metadata?: Json
          organization_id?: string | null
          started_at?: string
          student_user_id?: string
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "learning_sessions_tenant_id_organization_id_fkey"
            columns: ["tenant_id", "organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["tenant_id", "id"]
          },
          {
            foreignKeyName: "learning_sessions_tenant_id_student_user_id_fkey"
            columns: ["tenant_id", "student_user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["tenant_id", "id"]
          },
        ]
      }
      learning_skills: {
        Row: {
          code: string
          created_at: string
          description: string | null
          id: string
          name: string
          status: string
          subject_id: string
          updated_at: string
        }
        Insert: {
          code: string
          created_at?: string
          description?: string | null
          id?: string
          name: string
          status?: string
          subject_id: string
          updated_at?: string
        }
        Update: {
          code?: string
          created_at?: string
          description?: string | null
          id?: string
          name?: string
          status?: string
          subject_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "learning_skills_subject_id_fkey"
            columns: ["subject_id"]
            isOneToOne: false
            referencedRelation: "learning_subjects"
            referencedColumns: ["id"]
          },
        ]
      }
      learning_student_mastery: {
        Row: {
          attempts_count: number
          confidence_score: number
          correct_count: number
          created_at: string
          id: string
          last_assessed_at: string | null
          mastery_score: number
          next_review_at: string | null
          objective_id: string
          organization_id: string | null
          state: string
          student_user_id: string
          tenant_id: string
          updated_at: string
        }
        Insert: {
          attempts_count?: number
          confidence_score?: number
          correct_count?: number
          created_at?: string
          id?: string
          last_assessed_at?: string | null
          mastery_score?: number
          next_review_at?: string | null
          objective_id: string
          organization_id?: string | null
          state?: string
          student_user_id: string
          tenant_id: string
          updated_at?: string
        }
        Update: {
          attempts_count?: number
          confidence_score?: number
          correct_count?: number
          created_at?: string
          id?: string
          last_assessed_at?: string | null
          mastery_score?: number
          next_review_at?: string | null
          objective_id?: string
          organization_id?: string | null
          state?: string
          student_user_id?: string
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "learning_student_mastery_objective_id_fkey"
            columns: ["objective_id"]
            isOneToOne: false
            referencedRelation: "learning_objectives"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "learning_student_mastery_tenant_id_organization_id_fkey"
            columns: ["tenant_id", "organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["tenant_id", "id"]
          },
          {
            foreignKeyName: "learning_student_mastery_tenant_id_student_user_id_fkey"
            columns: ["tenant_id", "student_user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["tenant_id", "id"]
          },
        ]
      }
      learning_subjects: {
        Row: {
          code: string
          created_at: string
          description: string | null
          id: string
          name: string
          status: string
          updated_at: string
        }
        Insert: {
          code: string
          created_at?: string
          description?: string | null
          id?: string
          name: string
          status?: string
          updated_at?: string
        }
        Update: {
          code?: string
          created_at?: string
          description?: string | null
          id?: string
          name?: string
          status?: string
          updated_at?: string
        }
        Relationships: []
      }
      learning_term_grade_history: {
        Row: {
          calculation: Json
          captured_at: string
          class_subject_id: string
          finalized_at: string | null
          finalized_by: string | null
          id: string
          letter_grade: string | null
          organization_id: string
          score: number
          snapshot_reason: string | null
          status: string
          student_user_id: string
          term_grade_id: string
          term_id: string
        }
        Insert: {
          calculation?: Json
          captured_at?: string
          class_subject_id: string
          finalized_at?: string | null
          finalized_by?: string | null
          id?: string
          letter_grade?: string | null
          organization_id: string
          score: number
          snapshot_reason?: string | null
          status: string
          student_user_id: string
          term_grade_id: string
          term_id: string
        }
        Update: {
          calculation?: Json
          captured_at?: string
          class_subject_id?: string
          finalized_at?: string | null
          finalized_by?: string | null
          id?: string
          letter_grade?: string | null
          organization_id?: string
          score?: number
          snapshot_reason?: string | null
          status?: string
          student_user_id?: string
          term_grade_id?: string
          term_id?: string
        }
        Relationships: []
      }
      learning_term_grades: {
        Row: {
          calculation: Json
          class_group_id: string
          class_subject_id: string
          created_at: string
          finalized_at: string | null
          finalized_by: string | null
          id: string
          letter_grade: string | null
          notes: Json
          organization_id: string
          override_grade: string | null
          override_reason: string | null
          override_score: number | null
          score: number
          status: string
          student_user_id: string
          tenant_id: string
          term_id: string
          updated_at: string
        }
        Insert: {
          calculation?: Json
          class_group_id: string
          class_subject_id: string
          created_at?: string
          finalized_at?: string | null
          finalized_by?: string | null
          id?: string
          letter_grade?: string | null
          notes?: Json
          organization_id: string
          override_grade?: string | null
          override_reason?: string | null
          override_score?: number | null
          score: number
          status?: string
          student_user_id: string
          tenant_id: string
          term_id: string
          updated_at?: string
        }
        Update: {
          calculation?: Json
          class_group_id?: string
          class_subject_id?: string
          created_at?: string
          finalized_at?: string | null
          finalized_by?: string | null
          id?: string
          letter_grade?: string | null
          notes?: Json
          organization_id?: string
          override_grade?: string | null
          override_reason?: string | null
          override_score?: number | null
          score?: number
          status?: string
          student_user_id?: string
          tenant_id?: string
          term_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "learning_term_grades_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "term_grade_class_subject_group_fk"
            columns: ["organization_id", "class_group_id", "class_subject_id"]
            isOneToOne: false
            referencedRelation: "learning_class_subjects"
            referencedColumns: ["organization_id", "class_group_id", "id"]
          },
          {
            foreignKeyName: "term_grade_creator_fk"
            columns: ["tenant_id", "finalized_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["tenant_id", "id"]
          },
          {
            foreignKeyName: "term_grade_org_class_fk"
            columns: ["organization_id", "class_group_id"]
            isOneToOne: false
            referencedRelation: "learning_class_groups"
            referencedColumns: ["organization_id", "id"]
          },
          {
            foreignKeyName: "term_grade_org_term_fk"
            columns: ["organization_id", "term_id"]
            isOneToOne: false
            referencedRelation: "learning_terms"
            referencedColumns: ["organization_id", "id"]
          },
        ]
      }
      learning_terms: {
        Row: {
          academic_year_id: string
          code: string
          created_at: string
          ends_on: string
          id: string
          name: string
          organization_id: string
          sequence_no: number
          starts_on: string
          status: string
          updated_at: string
        }
        Insert: {
          academic_year_id: string
          code: string
          created_at?: string
          ends_on: string
          id?: string
          name: string
          organization_id: string
          sequence_no: number
          starts_on: string
          status?: string
          updated_at?: string
        }
        Update: {
          academic_year_id?: string
          code?: string
          created_at?: string
          ends_on?: string
          id?: string
          name?: string
          organization_id?: string
          sequence_no?: number
          starts_on?: string
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "term_org_year_fk"
            columns: ["organization_id", "academic_year_id"]
            isOneToOne: false
            referencedRelation: "learning_academic_years"
            referencedColumns: ["organization_id", "id"]
          },
        ]
      }
      learning_topics: {
        Row: {
          code: string
          created_at: string
          description: string | null
          id: string
          name: string
          sequence_no: number
          skill_id: string
          status: string
          updated_at: string
        }
        Insert: {
          code: string
          created_at?: string
          description?: string | null
          id?: string
          name: string
          sequence_no?: number
          skill_id: string
          status?: string
          updated_at?: string
        }
        Update: {
          code?: string
          created_at?: string
          description?: string | null
          id?: string
          name?: string
          sequence_no?: number
          skill_id?: string
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "learning_topics_skill_id_fkey"
            columns: ["skill_id"]
            isOneToOne: false
            referencedRelation: "learning_skills"
            referencedColumns: ["id"]
          },
        ]
      }
      learning_vocabulary_entries: {
        Row: {
          created_at: string
          created_by: string
          definition: string
          difficulty: string
          example_sentence: string | null
          id: string
          language_code: string
          normalized_word: string
          organization_id: string
          part_of_speech: string | null
          pronunciation: string | null
          status: string
          tenant_id: string
          topic: string | null
          translation: string | null
          translation_language_code: string | null
          updated_at: string
          updated_by: string
          word: string
          word_forms: string[]
          synonyms: string[]
          antonyms: string[]
        }
        Insert: {
          created_at?: string
          created_by: string
          definition: string
          difficulty?: string
          example_sentence?: string | null
          id?: string
          language_code?: string
          organization_id: string
          part_of_speech?: string | null
          pronunciation?: string | null
          status?: string
          tenant_id: string
          topic?: string | null
          translation?: string | null
          translation_language_code?: string | null
          updated_at?: string
          updated_by: string
          word: string
          word_forms?: string[]
          synonyms?: string[]
          antonyms?: string[]
        }
        Update: {
          created_at?: string
          created_by?: string
          definition?: string
          difficulty?: string
          example_sentence?: string | null
          id?: string
          language_code?: string
          organization_id?: string
          part_of_speech?: string | null
          pronunciation?: string | null
          status?: string
          tenant_id?: string
          topic?: string | null
          translation?: string | null
          translation_language_code?: string | null
          updated_at?: string
          updated_by?: string
          word?: string
          word_forms?: string[]
          synonyms?: string[]
          antonyms?: string[]
        }
        Relationships: []
      }
      learning_vocabulary_examples: {
        Row: {
          created_at: string
          created_by: string
          id: string
          language_code: string
          organization_id: string
          sequence_no: number
          sentence: string
          tenant_id: string
          translated_sentence: string | null
          translation_language_code: string | null
          updated_at: string
          updated_by: string
          vocabulary_entry_id: string
        }
        Insert: {
          created_at?: string
          created_by: string
          id?: string
          language_code?: string
          organization_id: string
          sequence_no?: number
          sentence: string
          tenant_id: string
          translated_sentence?: string | null
          translation_language_code?: string | null
          updated_at?: string
          updated_by: string
          vocabulary_entry_id: string
        }
        Update: {
          created_at?: string
          created_by?: string
          id?: string
          language_code?: string
          organization_id?: string
          sequence_no?: number
          sentence?: string
          tenant_id?: string
          translated_sentence?: string | null
          translation_language_code?: string | null
          updated_at?: string
          updated_by?: string
          vocabulary_entry_id?: string
        }
        Relationships: []
      }
      learning_vocabulary_objectives: {
        Row: {
          created_at: string
          created_by: string
          id: string
          objective_id: string
          organization_id: string
          tenant_id: string
          vocabulary_entry_id: string
        }
        Insert: {
          created_at?: string
          created_by: string
          id?: string
          objective_id: string
          organization_id: string
          tenant_id: string
          vocabulary_entry_id: string
        }
        Update: {
          created_at?: string
          created_by?: string
          id?: string
          objective_id?: string
          organization_id?: string
          tenant_id?: string
          vocabulary_entry_id?: string
        }
        Relationships: []
      }
      learning_vocabulary_progress: {
        Row: {
          correct_count: number
          created_at: string
          ease_factor: number
          id: string
          incorrect_count: number
          interval_days: number
          last_answer_correct: boolean | null
          last_practiced_at: string
          next_review_at: string
          organization_id: string
          review_count: number
          status: string
          tenant_id: string
          updated_at: string
          user_id: string
          vocabulary_entry_id: string
        }
        Insert: {
          correct_count?: number
          created_at?: string
          ease_factor?: number
          id?: string
          incorrect_count?: number
          interval_days?: number
          last_answer_correct?: boolean | null
          last_practiced_at?: string
          next_review_at?: string
          organization_id: string
          review_count?: number
          status?: string
          tenant_id: string
          updated_at?: string
          user_id: string
          vocabulary_entry_id: string
        }
        Update: {
          correct_count?: number
          created_at?: string
          ease_factor?: number
          id?: string
          incorrect_count?: number
          interval_days?: number
          last_answer_correct?: boolean | null
          last_practiced_at?: string
          next_review_at?: string
          organization_id?: string
          review_count?: number
          status?: string
          tenant_id?: string
          updated_at?: string
          user_id?: string
          vocabulary_entry_id?: string
        }
        Relationships: []
      }
      learning_vocabulary_translations: {
        Row: {
          audio_url: string | null
          created_at: string
          created_by: string
          id: string
          language_code: string
          organization_id: string
          pronunciation: string | null
          tenant_id: string
          transliteration: string | null
          translation: string
          updated_at: string
          updated_by: string
          vocabulary_entry_id: string
        }
        Insert: {
          audio_url?: string | null
          created_at?: string
          created_by: string
          id?: string
          language_code: string
          organization_id: string
          pronunciation?: string | null
          tenant_id: string
          transliteration?: string | null
          translation: string
          updated_at?: string
          updated_by: string
          vocabulary_entry_id: string
        }
        Update: {
          audio_url?: string | null
          created_at?: string
          created_by?: string
          id?: string
          language_code?: string
          organization_id?: string
          pronunciation?: string | null
          tenant_id?: string
          transliteration?: string | null
          translation?: string
          updated_at?: string
          updated_by?: string
          vocabulary_entry_id?: string
        }
        Relationships: []
      }
      organization_memberships: {
        Row: {
          created_at: string
          id: string
          organization_id: string
          role_id: string | null
          status: string
          tenant_id: string
          updated_at: string
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          organization_id: string
          role_id?: string | null
          status?: string
          tenant_id: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          organization_id?: string
          role_id?: string | null
          status?: string
          tenant_id?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "organization_memberships_org_fk"
            columns: ["tenant_id", "organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["tenant_id", "id"]
          },
          {
            foreignKeyName: "organization_memberships_role_fk"
            columns: ["tenant_id", "role_id"]
            isOneToOne: false
            referencedRelation: "roles"
            referencedColumns: ["tenant_id", "id"]
          },
          {
            foreignKeyName: "organization_memberships_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "organization_memberships_user_fk"
            columns: ["tenant_id", "user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["tenant_id", "id"]
          },
        ]
      }
      learning_timetable_entries: {
        Row: {
          id: string
          tenant_id: string
          organization_id: string
          class_group_id: string
          subject_id: string
          teacher_user_id: string | null
          day_of_week: number
          starts_at: string
          ends_at: string
          room: string | null
          notes: string | null
          status: string
          created_by: string
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          tenant_id: string
          organization_id: string
          class_group_id: string
          subject_id: string
          teacher_user_id?: string | null
          day_of_week: number
          starts_at: string
          ends_at: string
          room?: string | null
          notes?: string | null
          status?: string
          created_by: string
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          tenant_id?: string
          organization_id?: string
          class_group_id?: string
          subject_id?: string
          teacher_user_id?: string | null
          day_of_week?: number
          starts_at?: string
          ends_at?: string
          room?: string | null
          notes?: string | null
          status?: string
          created_by?: string
          created_at?: string
          updated_at?: string
        }
        Relationships: []
      }
      organizations: {
        Row: {
          code: string
          country: string
          created_at: string
          currency: string
          id: string
          name: string
          status: string
          tenant_id: string
          timezone: string
          updated_at: string
        }
        Insert: {
          code: string
          country: string
          created_at?: string
          currency: string
          id?: string
          name: string
          status?: string
          tenant_id: string
          timezone: string
          updated_at?: string
        }
        Update: {
          code?: string
          country?: string
          created_at?: string
          currency?: string
          id?: string
          name?: string
          status?: string
          tenant_id?: string
          timezone?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "organizations_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      payment_refunds: {
        Row: {
          amount: number
          created_at: string
          id: string
          payment_id: string
          reference: string | null
          sales_order_id: string
          tenant_id: string
        }
        Insert: {
          amount: number
          created_at?: string
          id: string
          payment_id: string
          reference?: string | null
          sales_order_id: string
          tenant_id: string
        }
        Update: {
          amount?: number
          created_at?: string
          id?: string
          payment_id?: string
          reference?: string | null
          sales_order_id?: string
          tenant_id?: string
        }
        Relationships: []
      }
      payments: {
        Row: {
          amount: number
          created_at: string
          id: string
          method: string
          provider: string | null
          reference: string | null
          sales_order_id: string
          status: string
          tenant_id: string
          updated_at: string
        }
        Insert: {
          amount: number
          created_at: string
          id: string
          method: string
          provider?: string | null
          reference?: string | null
          sales_order_id: string
          status?: string
          tenant_id: string
          updated_at: string
        }
        Update: {
          amount?: number
          created_at?: string
          id?: string
          method?: string
          provider?: string | null
          reference?: string | null
          sales_order_id?: string
          status?: string
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "payments_sales_order_id_fkey"
            columns: ["sales_order_id"]
            isOneToOne: false
            referencedRelation: "sales_orders"
            referencedColumns: ["id"]
          },
        ]
      }
      permissions: {
        Row: {
          code: string
          created_at: string | null
          description: string | null
          id: string
        }
        Insert: {
          code: string
          created_at?: string | null
          description?: string | null
          id?: string
        }
        Update: {
          code?: string
          created_at?: string | null
          description?: string | null
          id?: string
        }
        Relationships: []
      }
      products: {
        Row: {
          barcode: string | null
          brand_id: string | null
          category_id: string | null
          cost_price: number
          created_at: string
          currency: string
          description: string | null
          id: string
          image_url: string | null
          name: string
          product_type: string
          selling_price: number
          sku: string
          status: string
          store_id: string | null
          tax_id: string | null
          tenant_id: string
          track_inventory: boolean
          unit_id: string | null
          updated_at: string
        }
        Insert: {
          barcode?: string | null
          brand_id?: string | null
          category_id?: string | null
          cost_price?: number
          created_at?: string
          currency?: string
          description?: string | null
          id?: string
          image_url?: string | null
          name: string
          product_type?: string
          selling_price?: number
          sku: string
          status?: string
          store_id?: string | null
          tax_id?: string | null
          tenant_id: string
          track_inventory?: boolean
          unit_id?: string | null
          updated_at?: string
        }
        Update: {
          barcode?: string | null
          brand_id?: string | null
          category_id?: string | null
          cost_price?: number
          created_at?: string
          currency?: string
          description?: string | null
          id?: string
          image_url?: string | null
          name?: string
          product_type?: string
          selling_price?: number
          sku?: string
          status?: string
          store_id?: string | null
          tax_id?: string | null
          tenant_id?: string
          track_inventory?: boolean
          unit_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "products_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      purchase_order_items: {
        Row: {
          created_at: string
          id: string
          line_total: number
          notes: string | null
          product_id: string
          purchase_order_id: string
          quantity: number
          received_quantity: number
          tax_amount: number
          tax_rate: number
          tenant_id: string
          unit_cost: number
          updated_at: string
        }
        Insert: {
          created_at?: string
          id?: string
          line_total?: number
          notes?: string | null
          product_id: string
          purchase_order_id: string
          quantity?: number
          received_quantity?: number
          tax_amount?: number
          tax_rate?: number
          tenant_id: string
          unit_cost?: number
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          line_total?: number
          notes?: string | null
          product_id?: string
          purchase_order_id?: string
          quantity?: number
          received_quantity?: number
          tax_amount?: number
          tax_rate?: number
          tenant_id?: string
          unit_cost?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "purchase_order_items_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "purchase_order_items_purchase_order_id_fkey"
            columns: ["purchase_order_id"]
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
          currency: string
          expected_delivery_date: string | null
          id: string
          notes: string | null
          order_date: string
          order_number: string
          status: string
          store_id: string | null
          subtotal: number
          supplier_id: string
          tax_amount: number
          tenant_id: string
          total_amount: number
          updated_at: string
          warehouse_id: string | null
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          currency?: string
          expected_delivery_date?: string | null
          id?: string
          notes?: string | null
          order_date?: string
          order_number: string
          status?: string
          store_id?: string | null
          subtotal?: number
          supplier_id: string
          tax_amount?: number
          tenant_id: string
          total_amount?: number
          updated_at?: string
          warehouse_id?: string | null
        }
        Update: {
          created_at?: string
          created_by?: string | null
          currency?: string
          expected_delivery_date?: string | null
          id?: string
          notes?: string | null
          order_date?: string
          order_number?: string
          status?: string
          store_id?: string | null
          subtotal?: number
          supplier_id?: string
          tax_amount?: number
          tenant_id?: string
          total_amount?: number
          updated_at?: string
          warehouse_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "purchase_orders_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "suppliers"
            referencedColumns: ["id"]
          },
        ]
      }
      purchase_return_items: {
        Row: {
          created_at: string
          id: string
          line_total: number
          product_id: string
          purchase_order_item_id: string
          purchase_return_id: string
          quantity: number
          reason: string | null
          tenant_id: string
          unit_cost: number
        }
        Insert: {
          created_at?: string
          id?: string
          line_total?: number
          product_id: string
          purchase_order_item_id: string
          purchase_return_id: string
          quantity: number
          reason?: string | null
          tenant_id: string
          unit_cost?: number
        }
        Update: {
          created_at?: string
          id?: string
          line_total?: number
          product_id?: string
          purchase_order_item_id?: string
          purchase_return_id?: string
          quantity?: number
          reason?: string | null
          tenant_id?: string
          unit_cost?: number
        }
        Relationships: [
          {
            foreignKeyName: "purchase_return_items_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "purchase_return_items_purchase_order_item_id_fkey"
            columns: ["purchase_order_item_id"]
            isOneToOne: false
            referencedRelation: "purchase_order_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "purchase_return_items_purchase_return_id_fkey"
            columns: ["purchase_return_id"]
            isOneToOne: false
            referencedRelation: "purchase_returns"
            referencedColumns: ["id"]
          },
        ]
      }
      purchase_returns: {
        Row: {
          created_at: string
          id: string
          purchase_order_id: string
          reason: string | null
          return_number: string
          status: string
          store_id: string
          supplier_id: string
          tenant_id: string
          total_amount: number
          updated_at: string
          warehouse_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          purchase_order_id: string
          reason?: string | null
          return_number: string
          status?: string
          store_id: string
          supplier_id: string
          tenant_id: string
          total_amount?: number
          updated_at?: string
          warehouse_id: string
        }
        Update: {
          created_at?: string
          id?: string
          purchase_order_id?: string
          reason?: string | null
          return_number?: string
          status?: string
          store_id?: string
          supplier_id?: string
          tenant_id?: string
          total_amount?: number
          updated_at?: string
          warehouse_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "purchase_returns_purchase_order_id_fkey"
            columns: ["purchase_order_id"]
            isOneToOne: false
            referencedRelation: "purchase_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "purchase_returns_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "suppliers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "purchase_returns_warehouse_id_fkey"
            columns: ["warehouse_id"]
            isOneToOne: false
            referencedRelation: "warehouses"
            referencedColumns: ["id"]
          },
        ]
      }
      role_permissions: {
        Row: {
          id: string
          permission_id: string
          role_id: string
        }
        Insert: {
          id?: string
          permission_id: string
          role_id: string
        }
        Update: {
          id?: string
          permission_id?: string
          role_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "role_permissions_permission_id_fkey"
            columns: ["permission_id"]
            isOneToOne: false
            referencedRelation: "permissions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "role_permissions_role_id_fkey"
            columns: ["role_id"]
            isOneToOne: false
            referencedRelation: "roles"
            referencedColumns: ["id"]
          },
        ]
      }
      roles: {
        Row: {
          created_at: string | null
          id: string
          name: string
          tenant_id: string | null
        }
        Insert: {
          created_at?: string | null
          id?: string
          name: string
          tenant_id?: string | null
        }
        Update: {
          created_at?: string | null
          id?: string
          name?: string
          tenant_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "roles_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      sales_order_items: {
        Row: {
          created_at: string
          discount_amount: number
          id: string
          line_total: number
          product_id: string
          quantity: number
          sales_order_id: string
          tax_rate: number
          tenant_id: string
          unit_price: number
          updated_at: string
        }
        Insert: {
          created_at?: string
          discount_amount?: number
          id?: string
          line_total?: number
          product_id: string
          quantity: number
          sales_order_id: string
          tax_rate?: number
          tenant_id: string
          unit_price?: number
          updated_at?: string
        }
        Update: {
          created_at?: string
          discount_amount?: number
          id?: string
          line_total?: number
          product_id?: string
          quantity?: number
          sales_order_id?: string
          tax_rate?: number
          tenant_id?: string
          unit_price?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "sales_order_items_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sales_order_items_sales_order_id_fkey"
            columns: ["sales_order_id"]
            isOneToOne: false
            referencedRelation: "sales_orders"
            referencedColumns: ["id"]
          },
        ]
      }
      sales_orders: {
        Row: {
          created_at: string
          customer_id: string | null
          discount_amount: number
          id: string
          notes: string | null
          order_number: string
          payment_status: string
          status: string
          store_id: string | null
          subtotal: number
          tax_amount: number
          tenant_id: string
          total_amount: number
          updated_at: string
          warehouse_id: string
        }
        Insert: {
          created_at?: string
          customer_id?: string | null
          discount_amount?: number
          id?: string
          notes?: string | null
          order_number: string
          payment_status?: string
          status?: string
          store_id?: string | null
          subtotal?: number
          tax_amount?: number
          tenant_id: string
          total_amount?: number
          updated_at?: string
          warehouse_id: string
        }
        Update: {
          created_at?: string
          customer_id?: string | null
          discount_amount?: number
          id?: string
          notes?: string | null
          order_number?: string
          payment_status?: string
          status?: string
          store_id?: string | null
          subtotal?: number
          tax_amount?: number
          tenant_id?: string
          total_amount?: number
          updated_at?: string
          warehouse_id?: string
        }
        Relationships: []
      }
      supplier_credit_ledger: {
        Row: {
          created_at: string
          credit: number
          debit: number
          description: string | null
          entry_type: string
          id: string
          reference_id: string | null
          reference_number: string | null
          reference_type: string | null
          store_id: string
          supplier_id: string
          tenant_id: string
        }
        Insert: {
          created_at?: string
          credit?: number
          debit?: number
          description?: string | null
          entry_type: string
          id?: string
          reference_id?: string | null
          reference_number?: string | null
          reference_type?: string | null
          store_id: string
          supplier_id: string
          tenant_id: string
        }
        Update: {
          created_at?: string
          credit?: number
          debit?: number
          description?: string | null
          entry_type?: string
          id?: string
          reference_id?: string | null
          reference_number?: string | null
          reference_type?: string | null
          store_id?: string
          supplier_id?: string
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "supplier_credit_ledger_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "suppliers"
            referencedColumns: ["id"]
          },
        ]
      }
      supplier_payments: {
        Row: {
          amount: number
          created_at: string
          id: string
          method: string
          notes: string | null
          paid_at: string
          payment_number: string
          reference: string | null
          status: string
          store_id: string
          supplier_id: string
          tenant_id: string
          updated_at: string
        }
        Insert: {
          amount: number
          created_at?: string
          id?: string
          method: string
          notes?: string | null
          paid_at?: string
          payment_number: string
          reference?: string | null
          status?: string
          store_id: string
          supplier_id: string
          tenant_id: string
          updated_at?: string
        }
        Update: {
          amount?: number
          created_at?: string
          id?: string
          method?: string
          notes?: string | null
          paid_at?: string
          payment_number?: string
          reference?: string | null
          status?: string
          store_id?: string
          supplier_id?: string
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "supplier_payments_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "suppliers"
            referencedColumns: ["id"]
          },
        ]
      }
      suppliers: {
        Row: {
          address: string | null
          contact_person: string | null
          created_at: string
          email: string | null
          id: string
          name: string
          payment_terms: string | null
          phone: string | null
          status: string
          store_id: string
          tax_id: string | null
          tenant_id: string
          updated_at: string
        }
        Insert: {
          address?: string | null
          contact_person?: string | null
          created_at?: string
          email?: string | null
          id?: string
          name: string
          payment_terms?: string | null
          phone?: string | null
          status?: string
          store_id: string
          tax_id?: string | null
          tenant_id: string
          updated_at?: string
        }
        Update: {
          address?: string | null
          contact_person?: string | null
          created_at?: string
          email?: string | null
          id?: string
          name?: string
          payment_terms?: string | null
          phone?: string | null
          status?: string
          store_id?: string
          tax_id?: string | null
          tenant_id?: string
          updated_at?: string
        }
        Relationships: []
      }
      tenants: {
        Row: {
          country: string
          created_at: string | null
          currency: string
          id: string
          name: string
        }
        Insert: {
          country: string
          created_at?: string | null
          currency: string
          id?: string
          name: string
        }
        Update: {
          country?: string
          created_at?: string | null
          currency?: string
          id?: string
          name?: string
        }
        Relationships: []
      }
      units: {
        Row: {
          created_at: string
          description: string | null
          id: string
          name: string
          status: string
          store_id: string
          symbol: string
          tenant_id: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          description?: string | null
          id?: string
          name: string
          status?: string
          store_id: string
          symbol: string
          tenant_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          description?: string | null
          id?: string
          name?: string
          status?: string
          store_id?: string
          symbol?: string
          tenant_id?: string
          updated_at?: string
        }
        Relationships: []
      }
      user_roles: {
        Row: {
          id: string
          role_id: string
          user_id: string
        }
        Insert: {
          id?: string
          role_id: string
          user_id: string
        }
        Update: {
          id?: string
          role_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_roles_role_id_fkey"
            columns: ["role_id"]
            isOneToOne: false
            referencedRelation: "roles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_roles_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      users: {
        Row: {
          auth_user_id: string | null
          created_at: string | null
          email: string
          id: string
          name: string
          tenant_id: string
        }
        Insert: {
          auth_user_id?: string | null
          created_at?: string | null
          email: string
          id?: string
          name: string
          tenant_id: string
        }
        Update: {
          auth_user_id?: string | null
          created_at?: string | null
          email?: string
          id?: string
          name?: string
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "users_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      warehouses: {
        Row: {
          address: string
          city: string
          code: string
          country: string
          created_at: string
          description: string | null
          id: string
          is_active: boolean
          is_default: boolean
          manager_name: string | null
          name: string
          phone: string | null
          postal_code: string
          province: string
          store_id: string
          tenant_id: string
          updated_at: string
        }
        Insert: {
          address?: string
          city?: string
          code: string
          country?: string
          created_at?: string
          description?: string | null
          id?: string
          is_active?: boolean
          is_default?: boolean
          manager_name?: string | null
          name: string
          phone?: string | null
          postal_code?: string
          province?: string
          store_id: string
          tenant_id: string
          updated_at?: string
        }
        Update: {
          address?: string
          city?: string
          code?: string
          country?: string
          created_at?: string
          description?: string | null
          id?: string
          is_active?: boolean
          is_default?: boolean
          manager_name?: string | null
          name?: string
          phone?: string | null
          postal_code?: string
          province?: string
          store_id?: string
          tenant_id?: string
          updated_at?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      create_learning_teacher_leave_request: {
        Args: { p_end_date: string; p_leave_type: string; p_organization_id: string; p_reason: string; p_start_date: string }
        Returns: string
      }
      review_learning_teacher_leave_request: {
        Args: { p_decision: string; p_request_id: string; p_review_note?: string | null }
        Returns: string
      }
      assign_learning_teacher_substitute: {
        Args: { p_coverage_date: string; p_leave_request_id: string; p_notes?: string | null; p_substitute_teacher_user_id: string; p_timetable_entry_id: string }
        Returns: string
      }
      cancel_learning_teacher_substitute_coverage: {
        Args: { p_coverage_id: string }
        Returns: string
      }
      get_learning_live_game_question: { Args: { p_session_id: string }; Returns: Json }
      cancel_learning_live_game_session: { Args: { p_session_id: string }; Returns: undefined }
      create_learning_live_game_session: { Args: { p_assessment_id: string; p_class_group_id: string; p_settings?: Json }; Returns: string }
      join_learning_live_game_session: { Args: { p_join_code: string }; Returns: string }
      start_learning_live_game_session: { Args: { p_session_id: string }; Returns: undefined }
      advance_learning_live_game_question: { Args: { p_session_id: string }; Returns: boolean }
      submit_learning_live_game_answer: { Args: { p_answer: Json; p_assessment_question_id: string; p_response_time_ms?: number | null; p_session_id: string }; Returns: Json }

      reserve_learning_ai_generation: {
        Args: { p_model: string; p_organization_id: string }
        Returns: {
          allowed: boolean
          daily_limit: number
          reset_at: string
          used_last_24_hours: number
        }[]
      }
      reserve_learning_student_ai_coach: {
        Args: { p_model: string; p_organization_id: string }
        Returns: {
          allowed: boolean
          daily_limit: number
          reset_at: string
          used_last_24_hours: number
        }[]
      }
      get_learning_parent_badge_awards: {
        Args: { p_student_user_id: string }
        Returns: {
          badge_code: string
          badge_title: string
          description: string
          awarded_at: string
        }[]
      }
      sync_learning_badge_awards: {
        Args: never
        Returns: {
          awarded_at: string
          badge_code: string
          badge_title: string
          created_at: string
          description: string
          evidence_count: number
          id: string
          rule_version: number
          student_user_id: string
          tenant_id: string
          updated_at: string
        }[]
      }
      get_learning_vocabulary_analytics: {
        Args: { p_organization_id: string }
        Returns: {
          accuracy_percent: number
          correct_count: number
          incorrect_count: number
          review_count: number
          students_due: number
          students_known: number
          students_practiced: number
          topic: string | null
          vocabulary_entry_id: string
          word: string
        }[]
      },
      record_learning_vocabulary_review: {
        Args: {
          p_is_correct: boolean
          p_organization_id: string
          p_vocabulary_entry_id: string
        }
        Returns: {
          correct_count: number
          created_at: string
          ease_factor: number
          id: string
          incorrect_count: number
          interval_days: number
          last_answer_correct: boolean | null
          last_practiced_at: string
          next_review_at: string
          organization_id: string
          review_count: number
          status: string
          tenant_id: string
          updated_at: string
          user_id: string
          vocabulary_entry_id: string
        }
      }
      get_learning_class_leaderboard: {
        Args: { p_class_group_id: string }
        Returns: {
          class_group_id: string
          class_name: string
          display_name: string
          xp_total: number
          rank: number
          is_current_user: boolean
        }[]
      }
      get_learning_student_daily_xp_goal: {
        Args: never
        Returns: number
      }
      set_learning_student_daily_xp_goal: {
        Args: { p_daily_xp_goal: number }
        Returns: number
      }
      get_learning_class_leaderboard_setting: {
        Args: { p_class_group_id: string }
        Returns: boolean
      }
      set_learning_class_leaderboard_enabled: {
        Args: { p_class_group_id: string; p_enabled: boolean }
        Returns: boolean
      }
      create_learning_school_competition: {
        Args: {
          p_organization_id: string
          p_title: string
          p_description: string
          p_target_type: string
          p_target_value: number
          p_bonus_xp: number
          p_starts_at: string
          p_ends_at: string
        }
        Returns: string
      }
      get_learning_school_competitions: {
        Args: { p_organization_id: string }
        Returns: {
          id: string
          title: string
          description: string
          target_type: string
          target_value: number
          bonus_xp: number
          starts_at: string
          ends_at: string
          status: string
        }[]
      }
      create_learning_class_team: {
        Args: { p_class_group_id: string; p_name: string; p_description: string }
        Returns: string
      }
      get_learning_class_teams: {
        Args: { p_class_group_id: string }
        Returns: { id: string; name: string; description: string; status: string; member_count: number }[]
      }
      get_learning_class_team_members: {
        Args: { p_class_group_id: string }
        Returns: { id: string; team_id: string; student_user_id: string; student_name: string }[]
      }
      assign_learning_student_to_team: {
        Args: { p_class_group_id: string; p_team_id: string; p_student_user_id: string }
        Returns: string
      }
      create_learning_team_challenge: {
        Args: {
          p_class_group_id: string
          p_title: string
          p_description: string
          p_target_type: string
          p_target_value: number
          p_bonus_xp: number
          p_starts_at: string
          p_ends_at: string
        }
        Returns: string
      }
      get_learning_team_challenges: {
        Args: { p_class_group_id: string }
        Returns: {
          id: string
          class_name: string
          title: string
          description: string
          target_type: string
          target_value: number
          bonus_xp: number
          starts_at: string
          ends_at: string
          status: string
        }[]
      }
      get_learning_team_challenge_standings: {
        Args: { p_challenge_id: string }
        Returns: {
          team_id: string
          team_name: string
          progress_value: number
          target_value: number
          progress_percent: number
          rank: number
          completed_assignments: number
          xp_earned: number
          has_met_target: boolean
          is_current_user_team: boolean
        }[]
      }
      set_learning_team_challenge_status: {
        Args: { p_challenge_id: string; p_status: string }
        Returns: string
      }
      get_learning_school_competition_standings: {
        Args: { p_competition_id: string }
        Returns: {
          class_group_id: string
          class_name: string
          progress_value: number
          target_value: number
          progress_percent: number
          rank: number
          completed_assignments: number
          xp_earned: number
          has_met_target: boolean
        }[]
      }
      set_learning_school_competition_status: {
        Args: { p_competition_id: string; p_status: string }
        Returns: string
      }
      redeem_learning_reward: {
        Args: { p_item_id: string }
        Returns: string
      }
      review_learning_reward_redemption: {
        Args: { p_redemption_id: string; p_decision: string; p_note?: string | null }
        Returns: undefined
      }
      accept_learning_parent_invitation: {
        Args: { p_invitation_id: string }
        Returns: string
      }
      create_learning_student_invitation: {
        Args: {
          p_class_group_id: string
          p_organization_id: string
          p_student_email: string
          p_student_name: string
        }
        Returns: string
      }
      revoke_learning_student_invitation: {
        Args: { p_invitation_id: string }
        Returns: boolean
      }
      accept_learning_student_invitation: {
        Args: { p_invitation_id: string }
        Returns: string
      }
      calculate_learning_term_grade: {
        Args: {
          p_class_subject_id: string
          p_student_user_id: string
          p_term_id: string
        }
        Returns: string
      }
      close_learning_assignment: {
        Args: { p_assignment_id: string }
        Returns: string
      }
      create_learning_gradebook_bulk_entries: {
        Args: { p_class_subject_id: string; p_rows: Json; p_term_id: string }
        Returns: number
      }
      create_learning_manual_gradebook_entry: {
        Args: {
          p_category_id?: string
          p_class_subject_id: string
          p_description?: string
          p_max_score: number
          p_score: number
          p_student_user_id: string
          p_term_id: string
          p_title: string
        }
        Returns: string
      }
      create_learning_parent_invitation: {
        Args: {
          p_organization_id: string
          p_parent_email: string
          p_parent_name: string
          p_relationship?: string
          p_student_user_id: string
        }
        Returns: string
      }
      delete_learning_manual_gradebook_entry: {
        Args: { p_entry_id: string; p_reason?: string }
        Returns: boolean
      }
      finalize_learning_term_grade: {
        Args: {
          p_class_subject_id: string
          p_student_user_id: string
          p_term_id: string
        }
        Returns: string
      }
      grade_learning_content_response: {
        Args: {
          p_max_score: number
          p_response_id: string
          p_score: number
          p_teacher_feedback?: string
        }
        Returns: string
      }
      get_current_user_permissions: {
        Args: never
        Returns: {
          permission_code: string
        }[]
      }
      get_current_user_tenant_id: { Args: never; Returns: string }
      has_permission: { Args: { permission_code: string }; Returns: boolean }
      set_learning_staff_membership_status: { Args: { p_membership_id: string; p_status: string }; Returns: boolean }
      is_organization_member: {
        Args: { target_organization_id: string }
        Returns: boolean
      }
      learning_can_manage_academic_records: {
        Args: { target_organization_id: string }
        Returns: boolean
      }
      list_learning_school_eligible_accounts: {
        Args: { p_organization_id: string }
        Returns: { email: string; id: string; name: string }[]
      }
      learning_current_user_id: { Args: never; Returns: string }
      learning_teacher_can_view_student: {
        Args: { target_user_id: string }
        Returns: boolean
      }
      override_learning_term_grade: {
        Args: {
          p_class_subject_id: string
          p_override_grade: string
          p_override_score: number
          p_reason: string
          p_student_user_id: string
          p_term_id: string
        }
        Returns: string
      }
      reassign_learning_assignment: {
        Args: {
          p_assignment_id: string
          p_due_at?: string
          p_student_user_id: string
        }
        Returns: string
      }
      reopen_learning_assignment: {
        Args: { p_assignment_id: string }
        Returns: string
      }
      reopen_learning_term_grade: {
        Args: {
          p_class_subject_id: string
          p_reason: string
          p_student_user_id: string
          p_term_id: string
        }
        Returns: string
      }
      verify_learning_pack_import_questions: {
        Args: { p_class_group_id: string; p_expected_questions: Json; p_organization_id: string }
        Returns: {
          is_complete: boolean
          issue: string | null
          question_code: string
          question_exists: boolean
        }[]
      }
      save_learning_question_evaluation_key: {
        Args: {
          p_evaluation_key: Json
          p_question_version_id: string
          p_scoring_rules: Json
        }
        Returns: undefined
      }
      grade_learning_attempt_answer: {
        Args: { p_answer_id: string; p_awarded_points: number; p_teacher_feedback?: string | null }
        Returns: Json
      }
      submit_learning_attempt: { Args: { p_attempt_id: string }; Returns: Json }
      update_learning_manual_gradebook_entry: {
        Args: {
          p_category_id?: string
          p_comment?: string
          p_entry_id: string
          p_late?: boolean
          p_max_score: number
          p_reason?: string
          p_score: number
          p_status?: string
          p_title: string
        }
        Returns: string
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
