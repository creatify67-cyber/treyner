import 'server-only'
import { createServerSupabase } from '@/lib/supabase/server'
import type { BodyEntry } from './types'

type Row = {
  date: string
  edited_at: string
  weight_kg: number | null
  waist_cm: number | null
  chest_cm: number | null
  hips_cm: number | null
  arm_cm: number | null
  thigh_cm: number | null
}

const columns = 'date, edited_at, weight_kg, waist_cm, chest_cm, hips_cm, arm_cm, thigh_cm'
const PAGE = 1000

const toEntry = (row: Row): BodyEntry => ({
  date: row.date,
  editedAt: row.edited_at,
  weightKg: row.weight_kg,
  waistCm: row.waist_cm,
  chestCm: row.chest_cm,
  hipsCm: row.hips_cm,
  armCm: row.arm_cm,
  thighCm: row.thigh_cm,
})

/** The signed-in person's days, cleared ones included, newest first. */
export async function listBody(): Promise<BodyEntry[]> {
  const supabase = await createServerSupabase()
  const rows: Row[] = []
  for (;;) {
    const { data, error, count } = await supabase
      .from('body_metrics')
      .select(columns, { count: 'exact' })
      .order('date', { ascending: false })
      .range(rows.length, rows.length + PAGE - 1)
      .overrideTypes<Row[], { merge: false }>()
    if (error) throw new Error(`Could not load measurements: ${error.message}`)
    rows.push(...data)
    if (data.length === 0 || rows.length >= (count ?? 0)) break
  }
  return rows.map(toEntry)
}

/** The newest day on which the signed-in person recorded a weight. */
export async function newestWeighIn(): Promise<BodyEntry | null> {
  const supabase = await createServerSupabase()
  const { data, error } = await supabase
    .from('body_metrics')
    .select(columns)
    .not('weight_kg', 'is', null)
    .order('date', { ascending: false })
    .limit(1)
    .overrideTypes<Row[], { merge: false }>()
  if (error) throw new Error(`Could not load the weight: ${error.message}`)
  return data[0] ? toEntry(data[0]) : null
}
