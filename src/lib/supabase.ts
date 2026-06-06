import { createClient } from '@supabase/supabase-js'

let rawUrl = (import.meta.env.VITE_SUPABASE_URL || '').trim()

// If only the project ID was stored (no protocol), construct the full URL
if (rawUrl && !rawUrl.startsWith('http')) {
  rawUrl = `https://${rawUrl}.supabase.co`
}

const SUPABASE_URL = rawUrl || 'https://placeholder.supabase.co'
const SUPABASE_KEY = (import.meta.env.VITE_SUPABASE_ANON_KEY || '').trim() || 'placeholder-key'

export const supabase = createClient(SUPABASE_URL, SUPABASE_KEY)

export type Database = {
  batches: {
    id: string
    name: string
    subject: string
    schedule: string
    teacher_name: string | null
    monthly_fee: number
    created_at: string
  }
  parents: {
    id: string
    name: string
    phone: string
    email: string | null
    whatsapp_opt_in: boolean
    created_at: string
  }
  students: {
    id: string
    name: string
    phone: string | null
    email: string | null
    batch_id: string | null
    parent_id: string | null
    fee_plan: string
    enrolled_at: string
    is_active: boolean
    created_at: string
  }
  attendance: {
    id: string
    student_id: string
    batch_id: string
    date: string
    status: 'present' | 'absent' | 'late'
    created_at: string
  }
  fees: {
    id: string
    student_id: string
    month: string
    amount_due: number
    amount_paid: number
    paid_at: string | null
    payment_mode: 'cash' | 'upi' | 'bank' | 'other' | null
    is_overdue: boolean
    notes: string | null
    created_at: string
  }
  notifications_log: {
    id: string
    student_id: string | null
    parent_id: string | null
    type: string | null
    channel: string | null
    message_body: string | null
    sent_at: string
    status: string
  }
}
