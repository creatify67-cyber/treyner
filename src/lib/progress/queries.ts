import 'server-only'
import type { Muscle } from '@/lib/import/types'
import { createServerSupabase } from '@/lib/supabase/server'
import { addDays } from './days'
import type { Trained } from './muscles'

type Row = { log_id: string; local_date: string; primary_muscles: Muscle[]; secondary_muscles: Muscle[] }

/** The signed-in person's finished exercises of the last 7 days, and one more for phones whose day is behind ours. */
export async function listTrained(): Promise<Trained[]> {
  const supabase = await createServerSupabase()
  const since = addDays(new Date().toISOString().slice(0, 10), -7)
  const { data, error } = await supabase.rpc('trained_exercises', { since })
  if (error) throw new Error(`Could not load trained muscles: ${error.message}`)
  return (data as Row[]).map((row) => ({
    logId: row.log_id,
    localDate: row.local_date,
    main: row.primary_muscles,
    helpers: row.secondary_muscles,
  }))
}
