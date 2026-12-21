import 'server-only'
import { cache } from 'react'
import type { Locale } from '@/i18n/routing'
import { getCurrentUser } from '@/lib/auth/current-user'
import { createServerSupabase } from '@/lib/supabase/server'
import { parseAnswers } from './parse'
import type { SavedAnswers, UserPlan } from './types'

type Row = {
  id: string
  kind: UserPlan['kind']
  plan_id: string | null
  titles: Partial<Record<Locale, string>>
  start_date: string
  days: (string | null)[]
  ended_on: string | null
  edited_at: string
}

/** The plans the signed-in person follows or followed, newest first. */
export async function listUserPlans(): Promise<UserPlan[]> {
  const supabase = await createServerSupabase()
  const { data, error } = await supabase
    .from('user_plans')
    .select('id, kind, plan_id, titles, start_date, days, ended_on, edited_at')
    .order('edited_at', { ascending: false })
    .limit(500)
    .overrideTypes<Row[], { merge: false }>()
  if (error) throw new Error(`Could not load plans: ${error.message}`)
  return data.map((row) => ({
    id: row.id,
    kind: row.kind,
    planId: row.plan_id,
    titles: row.titles,
    startDate: row.start_date,
    days: row.days,
    endedOn: row.ended_on,
    editedAt: row.edited_at,
  }))
}

/** The signed-in person's onboarding answers, or null before the first time. */
export const getAnswers = cache(async (): Promise<SavedAnswers | null> => {
  const user = await getCurrentUser()
  if (!user) return null
  const supabase = await createServerSupabase()
  // Admins may read every profile, so ask for this one.
  const { data, error } = await supabase
    .from('profiles')
    .select('goal, level, days_per_week, focus_areas, equipment, language, answered_at')
    .eq('id', user.id)
    .maybeSingle()
  if (error) throw new Error(`Could not load the answers: ${error.message}`)
  return (
    data &&
    parseAnswers({
      goal: data.goal,
      level: data.level,
      daysPerWeek: data.days_per_week,
      focusAreas: data.focus_areas,
      equipment: data.equipment,
      language: data.language,
      editedAt: data.answered_at,
    })
  )
})
