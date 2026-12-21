import 'server-only'
import type { Locale } from '@/i18n/routing'
import { isId } from '@/lib/exercises/parse'
import { createServerSupabase } from '@/lib/supabase/server'
import { pickName } from '@/lib/workouts/queries'
import type { WorkoutText } from '@/lib/workouts/types'
import type { AdminPlan, PlanRow } from './admin-types'

export async function listAdminPlans(locale: Locale): Promise<PlanRow[]> {
  const supabase = await createServerSupabase()
  const { data, error } = await supabase
    .from('plans')
    .select('id, slug, kind, level, featured, status, plan_translations (language, title), plan_days (count)')
    .is('deleted_at', null)
    .order('updated_at', { ascending: false })
    .overrideTypes<
      (Omit<PlanRow, 'title' | 'day_count'> & {
        plan_translations: { language: Locale; title: string }[]
        plan_days: { count: number }[]
      })[],
      { merge: false }
    >()
  if (error) throw new Error(`Could not load plans: ${error.message}`)
  return data.map(({ plan_translations, plan_days, ...row }) => ({
    ...row,
    title: pickName(plan_translations.map(({ language, title }) => ({ language, name: title })), locale, '') || null,
    day_count: plan_days[0]?.count ?? 0,
  }))
}

type StoredPlan = Omit<AdminPlan, 'days' | 'translations'> & {
  plan_translations: WorkoutText[]
  plan_days: { day: number; workout_id: string | null }[]
}

export async function getPlan(id: string): Promise<AdminPlan | null> {
  if (!isId(id)) return null
  const supabase = await createServerSupabase()
  const { data, error } = await supabase
    .from('plans')
    .select(
      `id, slug, kind, level, featured, status, updated_at,
       plan_translations (language, title, description, review_status, updated_at), plan_days (day, workout_id)`,
    )
    .eq('id', id)
    .is('deleted_at', null)
    .order('day', { referencedTable: 'plan_days' })
    .maybeSingle()
    .overrideTypes<StoredPlan, { merge: false }>()
  if (error) throw new Error(`Could not load the plan: ${error.message}`)
  if (!data) return null
  const { plan_translations, plan_days, ...plan } = data
  return {
    ...plan,
    translations: Object.fromEntries(plan_translations.map((text) => [text.language, text])),
    days: plan_days.map((day) => day.workout_id),
  }
}
