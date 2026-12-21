'use server'

import { getCurrentUser } from '@/lib/auth/current-user'
import { createServerSupabase } from '@/lib/supabase/server'
import { MAX_LOGS, parseWorkoutLogs } from './parse'

/**
 * Saves finished workouts for the signed-in person. Returns the ids now in the account, including
 * ones that were there already, or null when `owner` is not the one signed in: a page can stay open
 * while another tab signs out or changes accounts.
 */
export async function uploadLogs(input: unknown, owner: unknown): Promise<{ stored: string[] } | null> {
  if (!Array.isArray(input) || input.length > MAX_LOGS) return { stored: [] }
  // One odd log must not hold back the others.
  const logs = input.flatMap((item) => parseWorkoutLogs([item]) ?? [])
  const user = await getCurrentUser()
  if (!user || user.id !== owner) return null
  if (logs.length === 0) return { stored: [] }

  const supabase = await createServerSupabase()
  const results = await Promise.all(
    logs.map(async (log) => ((await supabase.rpc('save_workout_log', { log })).error ? null : log.id)),
  )
  return { stored: results.filter((id) => id !== null) }
}
