import 'server-only'
import type { Locale } from '@/i18n/routing'
import { createServerSupabase } from '@/lib/supabase/server'

export const dashboardPeriods = [7, 30, 90] as const
export type DashboardPeriod = (typeof dashboardPeriods)[number]

export type Dashboard = {
  /** The day in Tashkent. The lists below run up to it, oldest first. */
  today: string
  people: number
  newUsers: number[]
  active: number[]
  workouts: number[]
  top: {
    /** Null for a workout deleted since. */
    workoutId: string | null
    /** The name it was last done under. */
    title: string
    titles: Partial<Record<Locale, string>> | null
    count: number
    people: number
  }[]
  /** Of the people who joined at least `days` days ago, how many were active that long after, or later. */
  retention: { days: number; joined: number; kept: number }[]
}

export async function getDashboard(days: DashboardPeriod): Promise<Dashboard> {
  const supabase = await createServerSupabase()
  const { data, error } = await supabase.rpc('admin_dashboard', { days })
  if (error) throw new Error(`Could not load the dashboard: ${error.message}`)
  return data as Dashboard
}
