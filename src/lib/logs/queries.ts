import 'server-only'
import { createServerSupabase } from '@/lib/supabase/server'
import type { HistoryRow } from './types'

/** The signed-in person's finished workouts, newest first. */
export async function listWorkoutLogs(limit = 200): Promise<HistoryRow[]> {
  const supabase = await createServerSupabase()
  const { data, error } = await supabase
    .from('workout_logs')
    .select('id, title, started_at, local_date, duration_seconds, kcal')
    .order('started_at', { ascending: false })
    .limit(limit)
    .overrideTypes<
      { id: string; title: string; started_at: string; local_date: string; duration_seconds: number; kcal: number }[],
      { merge: false }
    >()
  if (error) throw new Error(`Could not load history: ${error.message}`)
  return data.map((row) => ({
    id: row.id,
    title: row.title,
    startedAt: row.started_at,
    localDate: row.local_date,
    durationSeconds: row.duration_seconds,
    kcal: Number(row.kcal),
  }))
}
