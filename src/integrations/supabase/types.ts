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
    PostgrestVersion: "14.18"
  }
  public: {
    Tables: {
      branch_receipts: {
        Row: {
          actual_card: number
          actual_cash: number
          branch_id: string
          closure_id: string
          difference: number | null
          expected_card: number
          expected_cash: number
          id: string
          shift_id: string
        }
        Insert: {
          actual_card: number
          actual_cash: number
          branch_id: string
          closure_id: string
          difference?: number | null
          expected_card: number
          expected_cash: number
          id?: string
          shift_id: string
        }
        Update: {
          actual_card?: number
          actual_cash?: number
          branch_id?: string
          closure_id?: string
          difference?: number | null
          expected_card?: number
          expected_cash?: number
          id?: string
          shift_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "branch_receipts_branch_id_fkey"
            columns: ["branch_id"]
            isOneToOne: false
            referencedRelation: "branches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "branch_receipts_closure_id_fkey"
            columns: ["closure_id"]
            isOneToOne: false
            referencedRelation: "day_closures"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "branch_receipts_shift_id_fkey"
            columns: ["shift_id"]
            isOneToOne: true
            referencedRelation: "cash_shifts"
            referencedColumns: ["id"]
          },
        ]
      }
      branches: {
        Row: {
          address: string | null
          created_at: string
          id: string
          is_central: boolean
          name: string
          phone: string | null
        }
        Insert: {
          address?: string | null
          created_at?: string
          id?: string
          is_central?: boolean
          name: string
          phone?: string | null
        }
        Update: {
          address?: string | null
          created_at?: string
          id?: string
          is_central?: boolean
          name?: string
          phone?: string | null
        }
        Relationships: []
      }
      cash_docs: {
        Row: {
          amount: number
          branch_id: string | null
          category: string
          created_at: string
          created_by: string | null
          currency: string
          date: string
          employee_id: string | null
          for_branch_id: string | null
          id: string
          investment_id: string | null
          kind: string
          note: string | null
          number: number
          party: string | null
          payment: string
          purchase_id: string | null
          receipt_id: string | null
          supplier_id: string | null
          transfer_id: string | null
        }
        Insert: {
          amount: number
          branch_id?: string | null
          category?: string
          created_at?: string
          created_by?: string | null
          currency?: string
          date?: string
          employee_id?: string | null
          for_branch_id?: string | null
          id?: string
          investment_id?: string | null
          kind: string
          note?: string | null
          number?: number
          party?: string | null
          payment?: string
          purchase_id?: string | null
          receipt_id?: string | null
          supplier_id?: string | null
          transfer_id?: string | null
        }
        Update: {
          amount?: number
          branch_id?: string | null
          category?: string
          created_at?: string
          created_by?: string | null
          currency?: string
          date?: string
          employee_id?: string | null
          for_branch_id?: string | null
          id?: string
          investment_id?: string | null
          kind?: string
          note?: string | null
          number?: number
          party?: string | null
          payment?: string
          purchase_id?: string | null
          receipt_id?: string | null
          supplier_id?: string | null
          transfer_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "cash_docs_branch_id_fkey"
            columns: ["branch_id"]
            isOneToOne: false
            referencedRelation: "branches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cash_docs_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cash_docs_purchase_id_fkey"
            columns: ["purchase_id"]
            isOneToOne: false
            referencedRelation: "purchases"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cash_docs_receipt_id_fkey"
            columns: ["receipt_id"]
            isOneToOne: false
            referencedRelation: "branch_receipts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cash_docs_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "suppliers"
            referencedColumns: ["id"]
          },
        ]
      }
      cash_docs_log: {
        Row: {
          action: string
          at: string
          by_user: string | null
          id: number
          new: Json | null
          number: number
          old: Json
        }
        Insert: {
          action: string
          at?: string
          by_user?: string | null
          id?: number
          new?: Json | null
          number: number
          old: Json
        }
        Update: {
          action?: string
          at?: string
          by_user?: string | null
          id?: number
          new?: Json | null
          number?: number
          old?: Json
        }
        Relationships: []
      }
      cash_plans: {
        Row: {
          amount: number
          category: string
          created_at: string
          created_by: string | null
          currency: string
          day: number
          doc_id: string | null
          done_at: string | null
          due_date: string
          employee_id: string | null
          for_branch_id: string | null
          id: string
          kind: string
          note: string | null
          party: string | null
          payment: string
          repeat: string
          supplier_id: string | null
        }
        Insert: {
          amount: number
          category: string
          created_at?: string
          created_by?: string | null
          currency: string
          day?: number
          doc_id?: string | null
          done_at?: string | null
          due_date: string
          employee_id?: string | null
          for_branch_id?: string | null
          id?: string
          kind?: string
          note?: string | null
          party?: string | null
          payment?: string
          repeat?: string
          supplier_id?: string | null
        }
        Update: {
          amount?: number
          category?: string
          created_at?: string
          created_by?: string | null
          currency?: string
          day?: number
          doc_id?: string | null
          done_at?: string | null
          due_date?: string
          employee_id?: string | null
          for_branch_id?: string | null
          id?: string
          kind?: string
          note?: string | null
          party?: string | null
          payment?: string
          repeat?: string
          supplier_id?: string | null
        }
        Relationships: []
      }
      cash_shifts: {
        Row: {
          branch_id: string
          card_sales: number
          cash_out: number
          cash_sales: number
          closed_at: string | null
          closing_cash: number | null
          id: string
          opened_at: string
          opened_by: string | null
          opening_cash: number
          sales_count: number
          status: string
        }
        Insert: {
          branch_id: string
          card_sales?: number
          cash_out?: number
          cash_sales?: number
          closed_at?: string | null
          closing_cash?: number | null
          id?: string
          opened_at?: string
          opened_by?: string | null
          opening_cash?: number
          sales_count?: number
          status?: string
        }
        Update: {
          branch_id?: string
          card_sales?: number
          cash_out?: number
          cash_sales?: number
          closed_at?: string | null
          closing_cash?: number | null
          id?: string
          opened_at?: string
          opened_by?: string | null
          opening_cash?: number
          sales_count?: number
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "cash_shifts_branch_id_fkey"
            columns: ["branch_id"]
            isOneToOne: false
            referencedRelation: "branches"
            referencedColumns: ["id"]
          },
        ]
      }
      clients: {
        Row: {
          ad_account_id: string | null
          created_at: string
          id: string
          monthly_budget: number
          name: string
          niche: string | null
          notes: string | null
          phone: string | null
          user_id: string
        }
        Insert: {
          ad_account_id?: string | null
          created_at?: string
          id?: string
          monthly_budget?: number
          name: string
          niche?: string | null
          notes?: string | null
          phone?: string | null
          user_id?: string
        }
        Update: {
          ad_account_id?: string | null
          created_at?: string
          id?: string
          monthly_budget?: number
          name?: string
          niche?: string | null
          notes?: string | null
          phone?: string | null
          user_id?: string
        }
        Relationships: []
      }
      day_closures: {
        Row: {
          actual_card: number
          actual_cash: number
          closed_at: string
          closed_by: string
          date: string
          expected_card: number
          expected_cash: number
          id: string
        }
        Insert: {
          actual_card?: number
          actual_cash?: number
          closed_at?: string
          closed_by: string
          date?: string
          expected_card?: number
          expected_cash?: number
          id?: string
        }
        Update: {
          actual_card?: number
          actual_cash?: number
          closed_at?: string
          closed_by?: string
          date?: string
          expected_card?: number
          expected_cash?: number
          id?: string
        }
        Relationships: []
      }
      deals: {
        Row: {
          assigned_to: string | null
          client_id: string | null
          created_at: string
          currency: string
          expected_close_date: string | null
          id: string
          lead_id: string | null
          notes: string | null
          stage: Database["public"]["Enums"]["deal_stage"]
          title: string
          updated_at: string
          user_id: string
          value: number
        }
        Insert: {
          assigned_to?: string | null
          client_id?: string | null
          created_at?: string
          currency?: string
          expected_close_date?: string | null
          id?: string
          lead_id?: string | null
          notes?: string | null
          stage?: Database["public"]["Enums"]["deal_stage"]
          title: string
          updated_at?: string
          user_id?: string
          value?: number
        }
        Update: {
          assigned_to?: string | null
          client_id?: string | null
          created_at?: string
          currency?: string
          expected_close_date?: string | null
          id?: string
          lead_id?: string | null
          notes?: string | null
          stage?: Database["public"]["Enums"]["deal_stage"]
          title?: string
          updated_at?: string
          user_id?: string
          value?: number
        }
        Relationships: [
          {
            foreignKeyName: "deals_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "deals_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
        ]
      }
      employees: {
        Row: {
          archived: boolean
          branch_id: string | null
          created_at: string
          currency: string
          daily_rate: number
          id: string
          is_owner: boolean
          name: string
          position: string | null
          user_id: string | null
        }
        Insert: {
          archived?: boolean
          branch_id?: string | null
          created_at?: string
          currency?: string
          daily_rate?: number
          id?: string
          is_owner?: boolean
          name: string
          position?: string | null
          user_id?: string | null
        }
        Update: {
          archived?: boolean
          branch_id?: string | null
          created_at?: string
          currency?: string
          daily_rate?: number
          id?: string
          is_owner?: boolean
          name?: string
          position?: string | null
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "employees_branch_id_fkey"
            columns: ["branch_id"]
            isOneToOne: false
            referencedRelation: "branches"
            referencedColumns: ["id"]
          },
        ]
      }
      exchange_rates: {
        Row: {
          created_at: string
          date: string
          id: string
          rate: number
        }
        Insert: {
          created_at?: string
          date?: string
          id?: string
          rate: number
        }
        Update: {
          created_at?: string
          date?: string
          id?: string
          rate?: number
        }
        Relationships: []
      }
      inventories: {
        Row: {
          blind: boolean
          branch_id: string
          created_at: string
          created_by: string | null
          date: string
          group_name: string | null
          id: string
          note: string | null
          number: number
          posted_at: string | null
          posted_by: string | null
          status: string
        }
        Insert: {
          blind?: boolean
          branch_id: string
          created_at?: string
          created_by?: string | null
          date?: string
          group_name?: string | null
          id?: string
          note?: string | null
          number?: number
          posted_at?: string | null
          posted_by?: string | null
          status?: string
        }
        Update: {
          blind?: boolean
          branch_id?: string
          created_at?: string
          created_by?: string | null
          date?: string
          group_name?: string | null
          id?: string
          note?: string | null
          number?: number
          posted_at?: string | null
          posted_by?: string | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "inventories_branch_id_fkey"
            columns: ["branch_id"]
            isOneToOne: false
            referencedRelation: "branches"
            referencedColumns: ["id"]
          },
        ]
      }
      inventory_item_costs: {
        Row: {
          cost_uzs: number
          item_id: string
        }
        Insert: {
          cost_uzs: number
          item_id: string
        }
        Update: {
          cost_uzs?: number
          item_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "inventory_item_costs_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: true
            referencedRelation: "inventory_items"
            referencedColumns: ["id"]
          },
        ]
      }
      inventory_items: {
        Row: {
          counted_at: string
          counted_by: string | null
          counted_qty: number
          id: string
          inventory_id: string
          product_id: string
          system_qty: number
        }
        Insert: {
          counted_at?: string
          counted_by?: string | null
          counted_qty: number
          id?: string
          inventory_id: string
          product_id: string
          system_qty: number
        }
        Update: {
          counted_at?: string
          counted_by?: string | null
          counted_qty?: number
          id?: string
          inventory_id?: string
          product_id?: string
          system_qty?: number
        }
        Relationships: [
          {
            foreignKeyName: "inventory_items_inventory_id_fkey"
            columns: ["inventory_id"]
            isOneToOne: false
            referencedRelation: "inventories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "inventory_items_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      investments: {
        Row: {
          amount_usd: number
          created_at: string
          date: string
          id: string
          kind: string
          note: string | null
        }
        Insert: {
          amount_usd: number
          created_at?: string
          date?: string
          id?: string
          kind: string
          note?: string | null
        }
        Update: {
          amount_usd?: number
          created_at?: string
          date?: string
          id?: string
          kind?: string
          note?: string | null
        }
        Relationships: []
      }
      leads: {
        Row: {
          campaign: string | null
          client_id: string | null
          created_at: string
          email: string | null
          id: string
          meta_lead_id: string | null
          name: string
          notes: string | null
          phone: string | null
          source: string
          status: Database["public"]["Enums"]["lead_status"]
          user_id: string
        }
        Insert: {
          campaign?: string | null
          client_id?: string | null
          created_at?: string
          email?: string | null
          id?: string
          meta_lead_id?: string | null
          name: string
          notes?: string | null
          phone?: string | null
          source?: string
          status?: Database["public"]["Enums"]["lead_status"]
          user_id?: string
        }
        Update: {
          campaign?: string | null
          client_id?: string | null
          created_at?: string
          email?: string | null
          id?: string
          meta_lead_id?: string | null
          name?: string
          notes?: string | null
          phone?: string | null
          source?: string
          status?: Database["public"]["Enums"]["lead_status"]
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "leads_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      meta_connections: {
        Row: {
          access_token: string
          created_at: string
          expires_at: string | null
          fb_name: string | null
          fb_user_id: string | null
          user_id: string
        }
        Insert: {
          access_token: string
          created_at?: string
          expires_at?: string | null
          fb_name?: string | null
          fb_user_id?: string | null
          user_id: string
        }
        Update: {
          access_token?: string
          created_at?: string
          expires_at?: string | null
          fb_name?: string | null
          fb_user_id?: string | null
          user_id?: string
        }
        Relationships: []
      }
      meta_oauth_states: {
        Row: {
          created_at: string
          redirect_uri: string
          state: string
          user_id: string
        }
        Insert: {
          created_at?: string
          redirect_uri: string
          state: string
          user_id: string
        }
        Update: {
          created_at?: string
          redirect_uri?: string
          state?: string
          user_id?: string
        }
        Relationships: []
      }
      product_costs: {
        Row: {
          cost_usd: number
          markup_type: string
          markup_value: number
          product_id: string
        }
        Insert: {
          cost_usd?: number
          markup_type?: string
          markup_value?: number
          product_id: string
        }
        Update: {
          cost_usd?: number
          markup_type?: string
          markup_value?: number
          product_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "product_costs_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: true
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      products: {
        Row: {
          archived: boolean
          barcode: string | null
          brand: string | null
          created_at: string
          description: string | null
          group_name: string | null
          id: string
          images: string[]
          min_qty: number
          name: string
          sale_price_uzs: number
          sku: string | null
          unit: string
        }
        Insert: {
          archived?: boolean
          barcode?: string | null
          brand?: string | null
          created_at?: string
          description?: string | null
          group_name?: string | null
          id?: string
          images?: string[]
          min_qty?: number
          name: string
          sale_price_uzs?: number
          sku?: string | null
          unit?: string
        }
        Update: {
          archived?: boolean
          barcode?: string | null
          brand?: string | null
          created_at?: string
          description?: string | null
          group_name?: string | null
          id?: string
          images?: string[]
          min_qty?: number
          name?: string
          sale_price_uzs?: number
          sku?: string | null
          unit?: string
        }
        Relationships: []
      }
      profiles: {
        Row: {
          account_type: string | null
          activated: boolean
          created_at: string
          email: string | null
          full_name: string | null
          id: string
          last_seen_at: string | null
          phone: string | null
        }
        Insert: {
          account_type?: string | null
          activated?: boolean
          created_at?: string
          email?: string | null
          full_name?: string | null
          id: string
          last_seen_at?: string | null
          phone?: string | null
        }
        Update: {
          account_type?: string | null
          activated?: boolean
          created_at?: string
          email?: string | null
          full_name?: string | null
          id?: string
          last_seen_at?: string | null
          phone?: string | null
        }
        Relationships: []
      }
      purchase_items: {
        Row: {
          id: string
          price: number
          product_id: string
          purchase_id: string
          qty: number
        }
        Insert: {
          id?: string
          price: number
          product_id: string
          purchase_id: string
          qty: number
        }
        Update: {
          id?: string
          price?: number
          product_id?: string
          purchase_id?: string
          qty?: number
        }
        Relationships: [
          {
            foreignKeyName: "purchase_items_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "purchase_items_purchase_id_fkey"
            columns: ["purchase_id"]
            isOneToOne: false
            referencedRelation: "purchases"
            referencedColumns: ["id"]
          },
        ]
      }
      purchases: {
        Row: {
          created_at: string
          created_by: string | null
          currency: string
          date: string
          expected_date: string | null
          id: string
          note: string | null
          number: number
          paid: number | null
          posted_at: string | null
          posted_by: string | null
          rate: number
          status: string
          supplier_id: string | null
          total: number
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          currency?: string
          date?: string
          expected_date?: string | null
          id?: string
          note?: string | null
          number?: number
          paid?: number | null
          posted_at?: string | null
          posted_by?: string | null
          rate?: number
          status?: string
          supplier_id?: string | null
          total?: number
        }
        Update: {
          created_at?: string
          created_by?: string | null
          currency?: string
          date?: string
          expected_date?: string | null
          id?: string
          note?: string | null
          number?: number
          paid?: number | null
          posted_at?: string | null
          posted_by?: string | null
          rate?: number
          status?: string
          supplier_id?: string | null
          total?: number
        }
        Relationships: [
          {
            foreignKeyName: "purchases_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "suppliers"
            referencedColumns: ["id"]
          },
        ]
      }
      sale_costs: {
        Row: {
          cogs_usd: number
          cogs_uzs: number
          sale_id: string
        }
        Insert: {
          cogs_usd?: number
          cogs_uzs?: number
          sale_id: string
        }
        Update: {
          cogs_usd?: number
          cogs_uzs?: number
          sale_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "sale_costs_sale_id_fkey"
            columns: ["sale_id"]
            isOneToOne: true
            referencedRelation: "sales"
            referencedColumns: ["id"]
          },
        ]
      }
      sale_items: {
        Row: {
          id: string
          list_price: number | null
          price_uzs: number
          product_id: string
          qty: number
          sale_id: string
        }
        Insert: {
          id?: string
          list_price?: number | null
          price_uzs: number
          product_id: string
          qty: number
          sale_id: string
        }
        Update: {
          id?: string
          list_price?: number | null
          price_uzs?: number
          product_id?: string
          qty?: number
          sale_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "sale_items_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sale_items_sale_id_fkey"
            columns: ["sale_id"]
            isOneToOne: false
            referencedRelation: "sales"
            referencedColumns: ["id"]
          },
        ]
      }
      sales: {
        Row: {
          branch_id: string
          cash_given: number | null
          cashier_name: string | null
          client_key: string | null
          created_at: string
          created_by: string | null
          discount_uzs: number
          id: string
          number: number
          payment: string
          return_of: string | null
          shift_id: string | null
          total_uzs: number
        }
        Insert: {
          branch_id: string
          cash_given?: number | null
          cashier_name?: string | null
          client_key?: string | null
          created_at?: string
          created_by?: string | null
          discount_uzs?: number
          id?: string
          number?: number
          payment?: string
          return_of?: string | null
          shift_id?: string | null
          total_uzs?: number
        }
        Update: {
          branch_id?: string
          cash_given?: number | null
          cashier_name?: string | null
          client_key?: string | null
          created_at?: string
          created_by?: string | null
          discount_uzs?: number
          id?: string
          number?: number
          payment?: string
          return_of?: string | null
          shift_id?: string | null
          total_uzs?: number
        }
        Relationships: [
          {
            foreignKeyName: "sales_branch_id_fkey"
            columns: ["branch_id"]
            isOneToOne: false
            referencedRelation: "branches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sales_return_of_fkey"
            columns: ["return_of"]
            isOneToOne: false
            referencedRelation: "sales"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sales_shift_id_fkey"
            columns: ["shift_id"]
            isOneToOne: false
            referencedRelation: "cash_shifts"
            referencedColumns: ["id"]
          },
        ]
      }
      staff: {
        Row: {
          branch_id: string | null
          created_at: string
          role: Database["public"]["Enums"]["erp_role"]
          user_id: string
        }
        Insert: {
          branch_id?: string | null
          created_at?: string
          role: Database["public"]["Enums"]["erp_role"]
          user_id: string
        }
        Update: {
          branch_id?: string | null
          created_at?: string
          role?: Database["public"]["Enums"]["erp_role"]
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "staff_branch_id_fkey"
            columns: ["branch_id"]
            isOneToOne: false
            referencedRelation: "branches"
            referencedColumns: ["id"]
          },
        ]
      }
      stock: {
        Row: {
          branch_id: string
          product_id: string
          qty: number
        }
        Insert: {
          branch_id: string
          product_id: string
          qty?: number
        }
        Update: {
          branch_id?: string
          product_id?: string
          qty?: number
        }
        Relationships: [
          {
            foreignKeyName: "stock_branch_id_fkey"
            columns: ["branch_id"]
            isOneToOne: false
            referencedRelation: "branches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      suppliers: {
        Row: {
          address: string | null
          archived: boolean
          bank_account: string | null
          contact_person: string | null
          created_at: string
          email: string | null
          group_name: string | null
          id: string
          inn: string | null
          name: string
          notes: string | null
          payment_terms: string | null
          phone: string | null
        }
        Insert: {
          address?: string | null
          archived?: boolean
          bank_account?: string | null
          contact_person?: string | null
          created_at?: string
          email?: string | null
          group_name?: string | null
          id?: string
          inn?: string | null
          name: string
          notes?: string | null
          payment_terms?: string | null
          phone?: string | null
        }
        Update: {
          address?: string | null
          archived?: boolean
          bank_account?: string | null
          contact_person?: string | null
          created_at?: string
          email?: string | null
          group_name?: string | null
          id?: string
          inn?: string | null
          name?: string
          notes?: string | null
          payment_terms?: string | null
          phone?: string | null
        }
        Relationships: []
      }
      tasks: {
        Row: {
          assigned_to: string | null
          client_id: string | null
          created_at: string
          deal_id: string | null
          description: string | null
          due_at: string | null
          id: string
          lead_id: string | null
          priority: Database["public"]["Enums"]["task_priority"]
          status: Database["public"]["Enums"]["task_status"]
          title: string
          updated_at: string
          user_id: string
        }
        Insert: {
          assigned_to?: string | null
          client_id?: string | null
          created_at?: string
          deal_id?: string | null
          description?: string | null
          due_at?: string | null
          id?: string
          lead_id?: string | null
          priority?: Database["public"]["Enums"]["task_priority"]
          status?: Database["public"]["Enums"]["task_status"]
          title: string
          updated_at?: string
          user_id?: string
        }
        Update: {
          assigned_to?: string | null
          client_id?: string | null
          created_at?: string
          deal_id?: string | null
          description?: string | null
          due_at?: string | null
          id?: string
          lead_id?: string | null
          priority?: Database["public"]["Enums"]["task_priority"]
          status?: Database["public"]["Enums"]["task_status"]
          title?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "tasks_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tasks_deal_id_fkey"
            columns: ["deal_id"]
            isOneToOne: false
            referencedRelation: "deals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tasks_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
        ]
      }
      team_members: {
        Row: {
          created_at: string
          id: string
          name: string
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          name: string
          user_id?: string
        }
        Update: {
          created_at?: string
          id?: string
          name?: string
          user_id?: string
        }
        Relationships: []
      }
      telegram_channels: {
        Row: {
          chat_id: string
          key: string
          updated_at: string
        }
        Insert: {
          chat_id: string
          key: string
          updated_at?: string
        }
        Update: {
          chat_id?: string
          key?: string
          updated_at?: string
        }
        Relationships: []
      }
      telegram_links: {
        Row: {
          chat_id: number
          created_at: string
          user_id: string
        }
        Insert: {
          chat_id: number
          created_at?: string
          user_id: string
        }
        Update: {
          chat_id?: number
          created_at?: string
          user_id?: string
        }
        Relationships: []
      }
      telegram_sections: {
        Row: {
          created_at: string
          key: string
          label: string
          report: string | null
          sort: number
        }
        Insert: {
          created_at?: string
          key?: string
          label: string
          report?: string | null
          sort?: number
        }
        Update: {
          created_at?: string
          key?: string
          label?: string
          report?: string | null
          sort?: number
        }
        Relationships: []
      }
      telegram_settings: {
        Row: {
          bot_token: string | null
          id: number
          updated_at: string
        }
        Insert: {
          bot_token?: string | null
          id?: number
          updated_at?: string
        }
        Update: {
          bot_token?: string | null
          id?: number
          updated_at?: string
        }
        Relationships: []
      }
      telegram_targets: {
        Row: {
          chat_id: string
          created_at: string
          id: string
          key: string
        }
        Insert: {
          chat_id: string
          created_at?: string
          id?: string
          key: string
        }
        Update: {
          chat_id?: string
          created_at?: string
          id?: string
          key?: string
        }
        Relationships: []
      }
      timesheets: {
        Row: {
          daily_rate: number | null
          bonus: number
          days_worked: number
          deduction: number
          employee_id: string
          id: string
          month: string
        }
        Insert: {
          daily_rate?: number | null
          bonus?: number
          days_worked?: number
          deduction?: number
          employee_id: string
          id?: string
          month: string
        }
        Update: {
          daily_rate?: number | null
          bonus?: number
          days_worked?: number
          deduction?: number
          employee_id?: string
          id?: string
          month?: string
        }
        Relationships: [
          {
            foreignKeyName: "timesheets_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
        ]
      }
      transfer_items: {
        Row: {
          id: string
          product_id: string
          qty: number
          transfer_id: string
        }
        Insert: {
          id?: string
          product_id: string
          qty: number
          transfer_id: string
        }
        Update: {
          id?: string
          product_id?: string
          qty?: number
          transfer_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "transfer_items_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "transfer_items_transfer_id_fkey"
            columns: ["transfer_id"]
            isOneToOne: false
            referencedRelation: "transfers"
            referencedColumns: ["id"]
          },
        ]
      }
      transfers: {
        Row: {
          created_at: string
          created_by: string | null
          date: string
          from_branch: string
          id: string
          note: string | null
          status: string
          to_branch: string
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          date?: string
          from_branch: string
          id?: string
          note?: string | null
          status?: string
          to_branch: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          date?: string
          from_branch?: string
          id?: string
          note?: string | null
          status?: string
          to_branch?: string
        }
        Relationships: [
          {
            foreignKeyName: "transfers_from_branch_fkey"
            columns: ["from_branch"]
            isOneToOne: false
            referencedRelation: "branches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "transfers_to_branch_fkey"
            columns: ["to_branch"]
            isOneToOne: false
            referencedRelation: "branches"
            referencedColumns: ["id"]
          },
        ]
      }
      user_roles: {
        Row: {
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Insert: {
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      add_stock: {
        Args: { _b: string; _p: string; _q: number }
        Returns: undefined
      }
      can_branch: { Args: { _b: string }; Returns: boolean }
      central_branch: { Args: never; Returns: string }
      close_shift: {
        Args: { _closing: number; _id: string }
        Returns: undefined
      }
      create_sale: {
        Args: { _b: string; _items: Json; _payment: string }
        Returns: string
      }
      current_rate: { Args: never; Returns: number }
      deposit_balance: {
        Args: never
        Returns: {
          card_uzs: number
          cash_uzs: number
          usd: number
          uzs: number
        }[]
      }
      gen_barcode: { Args: never; Returns: string }
      has_erp: {
        Args: { _r: Database["public"]["Enums"]["erp_role"][] }
        Returns: boolean
      }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      is_mgr: { Args: never; Returns: boolean }
      is_owner: { Args: never; Returns: boolean }
      is_staff: { Args: never; Returns: boolean }
      make_transfer: {
        Args: { _from: string; _items: Json; _note: string; _to: string }
        Returns: string
      }
      my_branch: { Args: never; Returns: string }
      my_role: { Args: never; Returns: Database["public"]["Enums"]["erp_role"] }
      open_shift: { Args: { _b: string; _opening: number }; Returns: string }
      cancel_inventory: { Args: { _id: string }; Returns: undefined }
      count_inventory: { Args: { _add: boolean; _id: string; _product: string; _qty: number | null }; Returns: number | null }
      finish_inventory: { Args: { _id: string; _zero_rest: boolean }; Returns: undefined }
      start_inventory: { Args: { _b: string; _blind: boolean; _group: string; _note: string }; Returns: string }
      submit_inventory: { Args: { _back: boolean; _id: string }; Returns: undefined }
      cancel_purchase: { Args: { _id: string; _refund: boolean }; Returns: undefined }
      pay_plan: { Args: { _amount: number; _date: string; _id: string }; Returns: string }
      pos_sale: { Args: { _b: string; _discount: number; _given: number | null; _items: Json; _key: string; _payment: string }; Returns: string }
      post_purchase: { Args: { _id: string }; Returns: undefined }
      purchase_debts: {
        Args: never
        Returns: {
          debt: number
          purchase_id: string
        }[]
      }
      receive_purchase: { Args: { _date: string; _id: string; _paid: number | null }; Returns: undefined }
      save_purchase: {
        Args: { _doc: Json; _id: string | null; _items: Json; _paid: number | null; _receive: boolean }
        Returns: string
      }
      return_sale: { Args: { _items: Json; _sale: string }; Returns: string }
      set_product_prices: { Args: { _items: Json }; Returns: number }
      settle_branch_shifts: {
        Args: { _date: string; _items: Json }
        Returns: string
      }
      supplier_balances: {
        Args: never
        Returns: {
          balance: number
          currency: string
          paid: number
          purchased: number
          supplier_id: string
        }[]
      }
      supplier_names: {
        Args: never
        Returns: {
          archived: boolean
          group_name: string | null
          id: string
          name: string
        }[]
      }
      supplier_statement: {
        Args: { _supplier: string }
        Returns: {
          created_at: string
          currency: string
          date: string
          delta: number
          kind: string
          note: string | null
          number: number | null
          purchase_id: string | null
        }[]
      }
      touch_presence: { Args: never; Returns: undefined }
      transfer_money: { Args: { _date: string; _from: string; _in: number; _note: string; _out: number; _to: string }; Returns: string }
    }
    Enums: {
      app_role: "super_admin" | "user"
      deal_stage:
        | "new"
        | "contacted"
        | "proposal"
        | "negotiation"
        | "won"
        | "lost"
      erp_role:
        | "seo"
        | "warehouse"
        | "cashier"
        | "branch_manager"
        | "accountant"
      lead_status: "new" | "contacted" | "qualified" | "won" | "lost"
      task_priority: "low" | "medium" | "high"
      task_status: "pending" | "done"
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
      app_role: ["super_admin", "user"],
      deal_stage: [
        "new",
        "contacted",
        "proposal",
        "negotiation",
        "won",
        "lost",
      ],
      erp_role: ["seo", "warehouse", "cashier", "branch_manager", "accountant"],
      lead_status: ["new", "contacted", "qualified", "won", "lost"],
      task_priority: ["low", "medium", "high"],
      task_status: ["pending", "done"],
    },
  },
} as const
