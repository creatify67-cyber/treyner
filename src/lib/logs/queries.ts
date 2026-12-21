import 'server-only'
import { createServerSupabase } from '@/lib/supabase/server'
import type { DayLog } from '@/lib/progress/stats'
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

type DayRow = { id: string; workout_id: string | null; local_date: string; duration_seconds: number; kcal: number }
const PAGE = 1000

/** Every finished workout of the signed-in person, with only what the sums on the Progress page need. */
export async function listDayLogs(): Promise<DayLog[]> {
  const supabase = await createServerSupabase()
  const rows: DayRow[] = []
  // The database hands out at most a page at a time.
  for (;;) {
    const { data, error, count } = await supabase
      .from('workout_logs')
      .select('id, workout_id, local_date, duration_seconds, kcal', { count: 'exact' })
      .order('id')
      .range(rows.length, rows.length + PAGE - 1)
      .overrideTypes<DayRow[], { merge: false }>()
    if (error) throw new Error(`Could not load workouts: ${error.message}`)
    rows.push(...data)
    if (data.length === 0 || rows.length >= (count ?? 0)) break
  }
  return rows.map((row) => ({
    id: row.id,
    localDate: row.local_date,
    durationSeconds: row.duration_seconds,
    kcal: Number(row.kcal),
    workoutId: row.workout_id,
  }))
}
