import 'server-only'
import { createServerSupabase } from '@/lib/supabase/server'

/** Set in admin_audit(). */
export const AUDIT_PAGE = 50

export const auditTables = [
  'exercises', 'exercise_translations', 'workouts', 'workout_translations', 'workout_items', 'plans', 'plan_translations', 'plan_days',
  'lessons', 'lesson_translations', 'announcements', 'announcement_translations', 'app_settings', 'user_roles', 'account_flags', 'users',
] as const
export const auditActions = ['insert', 'update', 'delete', 'export'] as const
export type AuditTable = (typeof auditTables)[number]
export type AuditAction = (typeof auditActions)[number]

export type AuditEntry = {
  id: number
  created_at: string
  /** Null for our own scripts and the SQL editor. */
  actor: string | null
  /** Null when that account was deleted since. */
  actor_email: string | null
  table_name: AuditTable
  row_id: string
  action: AuditAction
  before: Record<string, unknown> | null
  after: Record<string, unknown> | null
}

type Filters = { table?: AuditTable; action?: AuditAction; who?: string; page: number }

export async function listAudit({ table, action, who, page }: Filters): Promise<{ entries: AuditEntry[]; total: number }> {
  const supabase = await createServerSupabase()
  const { data, error } = await supabase.rpc('admin_audit', {
    only_table: table ?? null,
    only_action: action ?? null,
    who: who?.slice(0, 200) ?? null,
    page,
  })
  if (error) throw new Error(`Could not load the audit log: ${error.message}`)
  const entries = data as (AuditEntry & { total: number })[]
  return { entries, total: entries[0]?.total ?? 0 }
}
