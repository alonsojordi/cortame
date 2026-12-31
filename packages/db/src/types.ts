
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "public": {
          Tables: {
            "appointment_items": {
                  Row: {
                    "appointment_id": string,"duration_minutes": number,"id": string,"position": number,"salon_id": string,"service_id": string | null,"service_name": string,"staff_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "appointment_id": string,"duration_minutes": number,"id"?: string,"position"?: number,"salon_id": string,"service_id"?: string | null,"service_name": string,"staff_id": string
                  }
                  Update: {
                    "appointment_id"?: string,"duration_minutes"?: number,"id"?: string,"position"?: number,"salon_id"?: string,"service_id"?: string | null,"service_name"?: string,"staff_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "appointment_items_appointment_fkey"
      columns: ["appointment_id","salon_id"]
isOneToOne: false
      referencedRelation: "appointments"
      referencedColumns: ["id","salon_id"]
    },{
      foreignKeyName: "appointment_items_service_fkey"
      columns: ["service_id","salon_id"]
isOneToOne: false
      referencedRelation: "services"
      referencedColumns: ["id","salon_id"]
    },{
      foreignKeyName: "appointment_items_staff_fkey"
      columns: ["staff_id","salon_id"]
isOneToOne: false
      referencedRelation: "staff"
      referencedColumns: ["id","salon_id"]
    }
                  ]
                },"appointment_segments": {
                  Row: {
                    "appointment_id": string,"during": unknown,"id": string,"is_blocking": boolean,"kind": Database["public"]['Enums']["service_phase_kind"],"salon_id": string,"staff_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "appointment_id": string,"during": unknown,"id"?: string,"is_blocking"?: boolean,"kind"?: Database["public"]['Enums']["service_phase_kind"],"salon_id": string,"staff_id": string
                  }
                  Update: {
                    "appointment_id"?: string,"during"?: unknown,"id"?: string,"is_blocking"?: boolean,"kind"?: Database["public"]['Enums']["service_phase_kind"],"salon_id"?: string,"staff_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "appointment_segments_appointment_fkey"
      columns: ["appointment_id","salon_id"]
isOneToOne: false
      referencedRelation: "appointments"
      referencedColumns: ["id","salon_id"]
    },{
      foreignKeyName: "appointment_segments_staff_fkey"
      columns: ["staff_id","salon_id"]
isOneToOne: false
      referencedRelation: "staff"
      referencedColumns: ["id","salon_id"]
    }
                  ]
                },"appointment_series": {
                  Row: {
                    "client_id": string,"created_at": string,"created_by": string | null,"every_weeks": number,"id": string,"salon_id": string,"service_id": string | null,"staff_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "client_id": string,"created_at"?: string,"created_by"?: string | null,"every_weeks": number,"id"?: string,"salon_id": string,"service_id"?: string | null,"staff_id"?: string | null
                  }
                  Update: {
                    "client_id"?: string,"created_at"?: string,"created_by"?: string | null,"every_weeks"?: number,"id"?: string,"salon_id"?: string,"service_id"?: string | null,"staff_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "appointment_series_client_fk"
      columns: ["client_id","salon_id"]
isOneToOne: false
      referencedRelation: "clients"
      referencedColumns: ["id","salon_id"]
    },{
      foreignKeyName: "appointment_series_salon_id_fkey"
      columns: ["salon_id"]
isOneToOne: false
      referencedRelation: "salons"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "appointment_series_service_id_fkey"
      columns: ["service_id"]
isOneToOne: false
      referencedRelation: "services"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "appointment_series_staff_id_fkey"
      columns: ["staff_id"]
isOneToOne: false
      referencedRelation: "staff"
      referencedColumns: ["id"]
    }
                  ]
                },"appointments": {
                  Row: {
                    "arrived_at": string | null,"cancelled_at": string | null,"cancelled_by": string | null,"client_id": string,"confirmed_at": string | null,"contact_email": string | null,"contact_name": string,"created_at": string,"ends_at": string,"id": string,"import_batch_id": string | null,"locale": string,"manage_token_hash": string | null,"privacy_accepted_at": string | null,"reminded_at": string | null,"salon_id": string,"sequence": number,"series_id": string | null,"source": Database["public"]['Enums']["appointment_source"],"starts_at": string,"status": Database["public"]['Enums']["appointment_status"],"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "arrived_at"?: string | null,"cancelled_at"?: string | null,"cancelled_by"?: string | null,"client_id": string,"confirmed_at"?: string | null,"contact_email"?: string | null,"contact_name": string,"created_at"?: string,"ends_at": string,"id"?: string,"import_batch_id"?: string | null,"locale"?: string,"manage_token_hash"?: string | null,"privacy_accepted_at"?: string | null,"reminded_at"?: string | null,"salon_id": string,"sequence"?: number,"series_id"?: string | null,"source": Database["public"]['Enums']["appointment_source"],"starts_at": string,"status"?: Database["public"]['Enums']["appointment_status"],"updated_at"?: string
                  }
                  Update: {
                    "arrived_at"?: string | null,"cancelled_at"?: string | null,"cancelled_by"?: string | null,"client_id"?: string,"confirmed_at"?: string | null,"contact_email"?: string | null,"contact_name"?: string,"created_at"?: string,"ends_at"?: string,"id"?: string,"import_batch_id"?: string | null,"locale"?: string,"manage_token_hash"?: string | null,"privacy_accepted_at"?: string | null,"reminded_at"?: string | null,"salon_id"?: string,"sequence"?: number,"series_id"?: string | null,"source"?: Database["public"]['Enums']["appointment_source"],"starts_at"?: string,"status"?: Database["public"]['Enums']["appointment_status"],"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "appointments_client_fkey"
      columns: ["client_id","salon_id"]
isOneToOne: false
      referencedRelation: "clients"
      referencedColumns: ["id","salon_id"]
    },{
      foreignKeyName: "appointments_import_batch_id_fkey"
      columns: ["import_batch_id"]
isOneToOne: false
      referencedRelation: "import_batches"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "appointments_salon_id_fkey"
      columns: ["salon_id"]
isOneToOne: false
      referencedRelation: "salons"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "appointments_series_fk"
      columns: ["series_id","salon_id"]
isOneToOne: false
      referencedRelation: "appointment_series"
      referencedColumns: ["id","salon_id"]
    }
                  ]
                },"audit_log": {
                  Row: {
                    "action": string,"actor_id": string | null,"created_at": string,"id": number,"salon_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "action": string,"actor_id"?: string | null,"created_at"?: string,"id"?: never,"salon_id": string
                  }
                  Update: {
                    "action"?: string,"actor_id"?: string | null,"created_at"?: string,"id"?: never,"salon_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "audit_log_salon_id_fkey"
      columns: ["salon_id"]
isOneToOne: false
      referencedRelation: "salons"
      referencedColumns: ["id"]
    }
                  ]
                },"client_notes": {
                  Row: {
                    "body": string,"client_id": string,"created_at": string,"created_by": string | null,"id": string,"salon_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "body": string,"client_id": string,"created_at"?: string,"created_by"?: string | null,"id"?: string,"salon_id": string
                  }
                  Update: {
                    "body"?: string,"client_id"?: string,"created_at"?: string,"created_by"?: string | null,"id"?: string,"salon_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "client_notes_client_fkey"
      columns: ["client_id","salon_id"]
isOneToOne: false
      referencedRelation: "clients"
      referencedColumns: ["id","salon_id"]
    }
                  ]
                },"clients": {
                  Row: {
                    "anonymized_at": string | null,"created_at": string,"email": string | null,"id": string,"import_batch_id": string | null,"locale": string,"name": string,"notes": string | null,"phone": string | null,"salon_id": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "anonymized_at"?: string | null,"created_at"?: string,"email"?: string | null,"id"?: string,"import_batch_id"?: string | null,"locale"?: string,"name": string,"notes"?: string | null,"phone"?: string | null,"salon_id": string,"updated_at"?: string
                  }
                  Update: {
                    "anonymized_at"?: string | null,"created_at"?: string,"email"?: string | null,"id"?: string,"import_batch_id"?: string | null,"locale"?: string,"name"?: string,"notes"?: string | null,"phone"?: string | null,"salon_id"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "clients_import_batch_id_fkey"
      columns: ["import_batch_id"]
isOneToOne: false
      referencedRelation: "import_batches"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "clients_salon_id_fkey"
      columns: ["salon_id"]
isOneToOne: false
      referencedRelation: "salons"
      referencedColumns: ["id"]
    }
                  ]
                },"deletion_receipts": {
                  Row: {
                    "appointments_deleted": number | null,"cancelled_at": string | null,"clients_deleted": number | null,"executed_at": string | null,"fingerprint": string | null,"id": string,"requested_at": string,"salon_ref": string,"scheduled_at": string,"services_deleted": number | null,"staff_deleted": number | null,"status": string
                  }
                  ComputedFields: never
                  Insert: {
                    "appointments_deleted"?: number | null,"cancelled_at"?: string | null,"clients_deleted"?: number | null,"executed_at"?: string | null,"fingerprint"?: string | null,"id"?: string,"requested_at"?: string,"salon_ref": string,"scheduled_at": string,"services_deleted"?: number | null,"staff_deleted"?: number | null,"status"?: string
                  }
                  Update: {
                    "appointments_deleted"?: number | null,"cancelled_at"?: string | null,"clients_deleted"?: number | null,"executed_at"?: string | null,"fingerprint"?: string | null,"id"?: string,"requested_at"?: string,"salon_ref"?: string,"scheduled_at"?: string,"services_deleted"?: number | null,"staff_deleted"?: number | null,"status"?: string
                  }
                  Relationships: [
                    
                  ]
                },"import_batches": {
                  Row: {
                    "appointments_created": number,"clients_created": number,"created_at": string,"created_by": string | null,"id": string,"kind": string,"salon_id": string,"undone_at": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "appointments_created"?: number,"clients_created"?: number,"created_at"?: string,"created_by"?: string | null,"id"?: string,"kind": string,"salon_id": string,"undone_at"?: string | null
                  }
                  Update: {
                    "appointments_created"?: number,"clients_created"?: number,"created_at"?: string,"created_by"?: string | null,"id"?: string,"kind"?: string,"salon_id"?: string,"undone_at"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "import_batches_salon_id_fkey"
      columns: ["salon_id"]
isOneToOne: false
      referencedRelation: "salons"
      referencedColumns: ["id"]
    }
                  ]
                },"memberships": {
                  Row: {
                    "created_at": string,"id": string,"role": Database["public"]['Enums']["membership_role"],"salon_id": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"role": Database["public"]['Enums']["membership_role"],"salon_id": string,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"role"?: Database["public"]['Enums']["membership_role"],"salon_id"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "memberships_salon_id_fkey"
      columns: ["salon_id"]
isOneToOne: false
      referencedRelation: "salons"
      referencedColumns: ["id"]
    }
                  ]
                },"processing_agreements": {
                  Row: {
                    "accepted_at": string,"accepted_by": string | null,"salon_id": string,"version": string
                  }
                  ComputedFields: never
                  Insert: {
                    "accepted_at"?: string,"accepted_by"?: string | null,"salon_id": string,"version": string
                  }
                  Update: {
                    "accepted_at"?: string,"accepted_by"?: string | null,"salon_id"?: string,"version"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "processing_agreements_salon_id_fkey"
      columns: ["salon_id"]
isOneToOne: false
      referencedRelation: "salons"
      referencedColumns: ["id"]
    }
                  ]
                },"push_subscriptions": {
                  Row: {
                    "auth_secret": string,"created_at": string,"endpoint": string,"id": string,"locale": string,"p256dh": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "auth_secret": string,"created_at"?: string,"endpoint": string,"id"?: string,"locale"?: string,"p256dh": string,"user_id": string
                  }
                  Update: {
                    "auth_secret"?: string,"created_at"?: string,"endpoint"?: string,"id"?: string,"locale"?: string,"p256dh"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"salon_closures": {
                  Row: {
                    "created_at": string,"ends_on": string,"id": string,"name": string | null,"salon_id": string,"starts_on": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"ends_on": string,"id"?: string,"name"?: string | null,"salon_id": string,"starts_on": string
                  }
                  Update: {
                    "created_at"?: string,"ends_on"?: string,"id"?: string,"name"?: string | null,"salon_id"?: string,"starts_on"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "salon_closures_salon_id_fkey"
      columns: ["salon_id"]
isOneToOne: false
      referencedRelation: "salons"
      referencedColumns: ["id"]
    }
                  ]
                },"salon_deletions": {
                  Row: {
                    "receipt_id": string,"requested_at": string,"requested_by": string | null,"salon_id": string,"scheduled_at": string,"wait_days": number
                  }
                  ComputedFields: never
                  Insert: {
                    "receipt_id": string,"requested_at"?: string,"requested_by"?: string | null,"salon_id": string,"scheduled_at": string,"wait_days": number
                  }
                  Update: {
                    "receipt_id"?: string,"requested_at"?: string,"requested_by"?: string | null,"salon_id"?: string,"scheduled_at"?: string,"wait_days"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "salon_deletions_receipt_id_fkey"
      columns: ["receipt_id"]
isOneToOne: false
      referencedRelation: "deletion_receipts"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "salon_deletions_salon_id_fkey"
      columns: ["salon_id"]
isOneToOne: true
      referencedRelation: "salons"
      referencedColumns: ["id"]
    }
                  ]
                },"salon_visits": {
                  Row: {
                    "day": string,"origin": string,"salon_id": string,"visits": number
                  }
                  ComputedFields: never
                  Insert: {
                    "day": string,"origin": string,"salon_id": string,"visits"?: number
                  }
                  Update: {
                    "day"?: string,"origin"?: string,"salon_id"?: string,"visits"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "salon_visits_salon_id_fkey"
      columns: ["salon_id"]
isOneToOne: false
      referencedRelation: "salons"
      referencedColumns: ["id"]
    }
                  ]
                },"salons": {
                  Row: {
                    "address": string | null,"booking_max_days_ahead": number,"booking_min_notice_minutes": number,"cancellation_policy": string | null,"cover_alt": string | null,"cover_path": string | null,"created_at": string,"default_locale": string,"id": string,"instagram": string | null,"listed": boolean,"logo_alt": string | null,"logo_path": string | null,"name": string,"phone": string | null,"setup_dismissed_at": string | null,"setup_hours_at": string | null,"setup_shared_at": string | null,"setup_solo_at": string | null,"slug": string,"time_zone": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "address"?: string | null,"booking_max_days_ahead"?: number,"booking_min_notice_minutes"?: number,"cancellation_policy"?: string | null,"cover_alt"?: string | null,"cover_path"?: string | null,"created_at"?: string,"default_locale"?: string,"id"?: string,"instagram"?: string | null,"listed"?: boolean,"logo_alt"?: string | null,"logo_path"?: string | null,"name": string,"phone"?: string | null,"setup_dismissed_at"?: string | null,"setup_hours_at"?: string | null,"setup_shared_at"?: string | null,"setup_solo_at"?: string | null,"slug": string,"time_zone"?: string,"updated_at"?: string
                  }
                  Update: {
                    "address"?: string | null,"booking_max_days_ahead"?: number,"booking_min_notice_minutes"?: number,"cancellation_policy"?: string | null,"cover_alt"?: string | null,"cover_path"?: string | null,"created_at"?: string,"default_locale"?: string,"id"?: string,"instagram"?: string | null,"listed"?: boolean,"logo_alt"?: string | null,"logo_path"?: string | null,"name"?: string,"phone"?: string | null,"setup_dismissed_at"?: string | null,"setup_hours_at"?: string | null,"setup_shared_at"?: string | null,"setup_solo_at"?: string | null,"slug"?: string,"time_zone"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"service_phases": {
                  Row: {
                    "duration_minutes": number,"id": string,"kind": Database["public"]['Enums']["service_phase_kind"],"position": number,"salon_id": string,"service_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "duration_minutes": number,"id"?: string,"kind": Database["public"]['Enums']["service_phase_kind"],"position": number,"salon_id": string,"service_id": string
                  }
                  Update: {
                    "duration_minutes"?: number,"id"?: string,"kind"?: Database["public"]['Enums']["service_phase_kind"],"position"?: number,"salon_id"?: string,"service_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "service_phases_service_fkey"
      columns: ["service_id","salon_id"]
isOneToOne: false
      referencedRelation: "services"
      referencedColumns: ["id","salon_id"]
    }
                  ]
                },"services": {
                  Row: {
                    "active": boolean,"buffer_minutes": number,"category": string | null,"created_at": string,"id": string,"name": string,"online_bookable": boolean,"price_cents": number | null,"price_from": boolean,"salon_id": string,"sort_order": number,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "active"?: boolean,"buffer_minutes"?: number,"category"?: string | null,"created_at"?: string,"id"?: string,"name": string,"online_bookable"?: boolean,"price_cents"?: number | null,"price_from"?: boolean,"salon_id": string,"sort_order"?: number,"updated_at"?: string
                  }
                  Update: {
                    "active"?: boolean,"buffer_minutes"?: number,"category"?: string | null,"created_at"?: string,"id"?: string,"name"?: string,"online_bookable"?: boolean,"price_cents"?: number | null,"price_from"?: boolean,"salon_id"?: string,"sort_order"?: number,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "services_salon_id_fkey"
      columns: ["salon_id"]
isOneToOne: false
      referencedRelation: "salons"
      referencedColumns: ["id"]
    }
                  ]
                },"staff": {
                  Row: {
                    "active": boolean,"color": number | null,"created_at": string,"custom_hours": boolean,"id": string,"name": string,"salon_id": string,"sort_order": number,"updated_at": string,"user_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "active"?: boolean,"color"?: number | null,"created_at"?: string,"custom_hours"?: boolean,"id"?: string,"name": string,"salon_id": string,"sort_order"?: number,"updated_at"?: string,"user_id"?: string | null
                  }
                  Update: {
                    "active"?: boolean,"color"?: number | null,"created_at"?: string,"custom_hours"?: boolean,"id"?: string,"name"?: string,"salon_id"?: string,"sort_order"?: number,"updated_at"?: string,"user_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "staff_salon_id_fkey"
      columns: ["salon_id"]
isOneToOne: false
      referencedRelation: "salons"
      referencedColumns: ["id"]
    }
                  ]
                },"staff_invitations": {
                  Row: {
                    "created_at": string,"email": string,"expires_at": string,"id": string,"invited_by": string | null,"salon_id": string,"staff_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"email": string,"expires_at"?: string,"id"?: string,"invited_by"?: string | null,"salon_id": string,"staff_id": string
                  }
                  Update: {
                    "created_at"?: string,"email"?: string,"expires_at"?: string,"id"?: string,"invited_by"?: string | null,"salon_id"?: string,"staff_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "staff_invitations_salon_id_fkey"
      columns: ["salon_id"]
isOneToOne: false
      referencedRelation: "salons"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "staff_invitations_staff_fkey"
      columns: ["staff_id","salon_id"]
isOneToOne: false
      referencedRelation: "staff"
      referencedColumns: ["id","salon_id"]
    }
                  ]
                },"staff_services": {
                  Row: {
                    "extra_minutes": number,"salon_id": string,"service_id": string,"staff_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "extra_minutes"?: number,"salon_id": string,"service_id": string,"staff_id": string
                  }
                  Update: {
                    "extra_minutes"?: number,"salon_id"?: string,"service_id"?: string,"staff_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "staff_services_service_fkey"
      columns: ["service_id","salon_id"]
isOneToOne: false
      referencedRelation: "services"
      referencedColumns: ["id","salon_id"]
    },{
      foreignKeyName: "staff_services_staff_fkey"
      columns: ["staff_id","salon_id"]
isOneToOne: false
      referencedRelation: "staff"
      referencedColumns: ["id","salon_id"]
    }
                  ]
                },"time_off": {
                  Row: {
                    "all_day": boolean,"created_at": string,"during": unknown,"id": string,"kind": string,"salon_id": string,"staff_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "all_day"?: boolean,"created_at"?: string,"during": unknown,"id"?: string,"kind"?: string,"salon_id": string,"staff_id": string
                  }
                  Update: {
                    "all_day"?: boolean,"created_at"?: string,"during"?: unknown,"id"?: string,"kind"?: string,"salon_id"?: string,"staff_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "time_off_staff_fkey"
      columns: ["staff_id","salon_id"]
isOneToOne: false
      referencedRelation: "staff"
      referencedColumns: ["id","salon_id"]
    }
                  ]
                },"working_hours": {
                  Row: {
                    "created_at": string,"ends_at": string,"id": string,"salon_id": string,"staff_id": string | null,"starts_at": string,"weekday": number
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"ends_at": string,"id"?: string,"salon_id": string,"staff_id"?: string | null,"starts_at": string,"weekday": number
                  }
                  Update: {
                    "created_at"?: string,"ends_at"?: string,"id"?: string,"salon_id"?: string,"staff_id"?: string | null,"starts_at"?: string,"weekday"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "working_hours_salon_id_fkey"
      columns: ["salon_id"]
isOneToOne: false
      referencedRelation: "salons"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "working_hours_staff_fkey"
      columns: ["staff_id","salon_id"]
isOneToOne: false
      referencedRelation: "staff"
      referencedColumns: ["id","salon_id"]
    }
                  ]
                }
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "accept_processing_agreement":
{ Args: { "p_salon_id": string,"p_version": string }; Returns: undefined
                           },
"accept_staff_invitation":
{ Args: { "p_invitation_id": string }; Returns: string
                           },
"add_client_note":
{ Args: { "p_body": string,"p_client_id": string }; Returns: string
                           },
"book_appointment":
{ Args: { "p_client_email"?: string,"p_client_name": string,"p_client_phone"?: string,"p_locale"?: string,"p_manage_token_hash"?: string,"p_salon_id": string,"p_service_id": string,"p_staff_ids": (string)[],"p_starts_at": string }; Returns: {
              "appointment_id": string,"ends_at": string,"staff_id": string,"starts_at": string
            }[]
                           },
"book_combo":
{ Args: { "p_attempts": Json,"p_client_email"?: string,"p_client_name": string,"p_client_phone"?: string,"p_locale"?: string,"p_manage_token_hash"?: string,"p_salon_id": string,"p_starts_at": string }; Returns: {
              "appointment_id": string,"ends_at": string,"starts_at": string
            }[]
                           },
"cancel_appointment":
{ Args: { "p_appointment_id": string }; Returns: undefined
                           },
"cancel_appointment_by_token":
{ Args: { "p_min_notice_minutes": number,"p_token_hash": string }; Returns: {
              "appointment_id": string,"starts_at": string
            }[]
                           },
"cancel_appointment_series":
{ Args: { "p_series_id": string }; Returns: {
              "appointment_id": string
            }[]
                           },
"cancel_salon_deletion":
{ Args: { "p_salon_id": string }; Returns: undefined
                           },
"clear_busy":
{ Args: { "p_staff_id": string }; Returns: undefined
                           },
"confirm_appointment_by_token":
{ Args: { "p_token_hash": string }; Returns: undefined
                           },
"create_appointment_series":
{ Args: { "p_client_email"?: string,"p_client_name": string,"p_client_phone"?: string,"p_every_weeks": number,"p_salon_id": string,"p_service_id": string,"p_staff_id": string,"p_starts_at": (string)[] }; Returns: {
              "appointment_id": string,"series_id": string,"starts_at": string
            }[]
                           },
"create_manual_appointment":
{ Args: { "p_client_email"?: string,"p_client_name": string,"p_client_phone"?: string,"p_salon_id": string,"p_service_id": string,"p_staff_id": string,"p_starts_at": string,"p_walk_in"?: boolean }; Returns: string
                           },
"create_salon":
{ Args: { "p_address"?: string,"p_agreement_version"?: string,"p_default_locale"?: string,"p_name": string,"p_phone"?: string,"p_slug": string,"p_time_zone"?: string }; Returns: string
                           },
"delete_client_note":
{ Args: { "p_note_id": string }; Returns: undefined
                           },
"delete_service":
{ Args: { "p_salon_id": string,"p_service_id": string }; Returns: string
                           },
"demo_account_kind":
{ Args: Record<PropertyKey, never>; Returns: string
                           },
"demo_directory":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"due_salon_deletions":
{ Args: Record<PropertyKey, never>; Returns: string[]
                           },
"erase_client":
{ Args: { "p_client_id": string }; Returns: undefined
                           },
"execute_salon_deletion":
{ Args: { "p_salon_id": string }; Returns: string
                           },
"get_platform_settings":
{ Args: Record<PropertyKey, never>; Returns: {
              "whatsapp_reminders": boolean
            }[]
                           },
"hit_rate_limit":
{ Args: { "p_key": string,"p_limit": number,"p_window_seconds": number }; Returns: boolean
                           },
"import_data":
{ Args: { "p_kind": string,"p_rows": Json,"p_salon_id": string }; Returns: Json
                           },
"is_demo_salon":
{ Args: { "p_salon_id": string }; Returns: boolean
                           },
"is_test_mode":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"list_salon_cities":
{ Args: { "p_include_demo"?: boolean }; Returns: {
              "city": string,"salons": number
            }[]
                           },
"list_salons":
{ Args: { "p_city"?: string,"p_include_demo"?: boolean }; Returns: {
              "address": string,"city": string,"name": string,"slug": string
            }[]
                           },
"mark_appointment_reminded":
{ Args: { "p_appointment_id": string,"p_token_hash": string }; Returns: undefined
                           },
"mark_setup_step":
{ Args: { "p_salon_id": string,"p_step": string }; Returns: undefined
                           },
"merge_clients":
{ Args: { "p_keep_id": string,"p_remove_id": string }; Returns: undefined
                           },
"move_appointment":
{ Args: { "p_appointment_id": string,"p_staff_id": string,"p_starts_at": string }; Returns: undefined
                           },
"my_staff_invitations":
{ Args: Record<PropertyKey, never>; Returns: {
              "id": string,"salon_name": string,"staff_name": string
            }[]
                           },
"owner_deletion_due":
{ Args: { "p_salon_id": string }; Returns: boolean
                           },
"owner_has_appointments":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"record_audit":
{ Args: { "p_action": string,"p_salon_id": string }; Returns: undefined
                           },
"record_salon_visit":
{ Args: { "p_origin": string,"p_salon_id": string }; Returns: undefined
                           },
"register_push_subscription":
{ Args: { "p_auth_secret": string,"p_endpoint": string,"p_locale": string,"p_p256dh": string }; Returns: undefined
                           },
"request_salon_deletion":
{ Args: { "p_salon_id": string,"p_wait_days": number }; Returns: Json
                           },
"reschedule_appointment_by_token":
{ Args: { "p_min_notice_minutes": number,"p_staff_ids": (string)[],"p_starts_at": string,"p_token_hash": string }; Returns: {
              "appointment_id": string,"ends_at": string,"staff_id": string,"starts_at": string
            }[]
                           },
"revoke_staff_access":
{ Args: { "p_salon_id": string,"p_staff_id": string }; Returns: undefined
                           },
"salon_report":
{ Args: { "p_absent_weeks"?: number,"p_from": string,"p_salon_id": string,"p_to": string }; Returns: Json
                           },
"save_salon_hours":
{ Args: { "p_hours": Json,"p_salon_id": string }; Returns: undefined
                           },
"save_service":
{ Args: { "p_active": boolean,"p_buffer_minutes": number,"p_category"?: string,"p_name": string,"p_online_bookable": boolean,"p_phases": Json,"p_price_cents"?: number,"p_price_from": boolean,"p_salon_id": string,"p_service_id"?: string }; Returns: string
                           },
"save_staff":
{ Args: { "p_active": boolean,"p_name": string,"p_salon_id": string,"p_services": Json,"p_staff_id"?: string }; Returns: string
                           },
"save_staff_color":
{ Args: { "p_color": number,"p_salon_id": string,"p_staff_id": string }; Returns: undefined
                           },
"save_staff_hours":
{ Args: { "p_custom": boolean,"p_hours": Json,"p_salon_id": string,"p_staff_id": string }; Returns: undefined
                           },
"search_salons":
{ Args: { "p_include_demo"?: boolean,"p_query": string }; Returns: {
              "address": string,"name": string,"slug": string
            }[]
                           },
"set_appointment_attendance":
{ Args: { "p_action": string,"p_appointment_id": string }; Returns: undefined
                           },
"set_busy_until":
{ Args: { "p_staff_id": string,"p_until": string }; Returns: string
                           },
"set_client_notes":
{ Args: { "p_client_id": string,"p_notes": string }; Returns: undefined
                           },
"set_platform_settings":
{ Args: { "p_whatsapp_reminders": boolean }; Returns: undefined
                           },
"undo_import":
{ Args: { "p_batch_id": string,"p_salon_id": string }; Returns: Json
                           },
"update_client_contact":
{ Args: { "p_client_id": string,"p_email"?: string,"p_name": string,"p_phone"?: string }; Returns: undefined
                           },
"verify_deletion_receipt":
{ Args: { "p_id": string }; Returns: Json
                           }
          }
          Enums: {
            "appointment_source": "online"|"manual"|"walk_in","appointment_status": "pending"|"confirmed"|"cancelled"|"completed"|"no_show","membership_role": "owner"|"staff"|"reception","service_phase_kind": "active"|"processing"
          }
          CompositeTypes: {
            [_ in never]: never
          }
        }
}

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
  ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
      Row: infer R
    }
    ? R
    : never
  : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
  ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
  : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
  ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
  : never

export const Constants = {
  "public": {
          Enums: {
            "appointment_source": ["online", "manual", "walk_in"],"appointment_status": ["pending", "confirmed", "cancelled", "completed", "no_show"],"membership_role": ["owner", "staff", "reception"],"service_phase_kind": ["active", "processing"]
          }
        }
} as const
