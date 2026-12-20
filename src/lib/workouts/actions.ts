'use server'

import { refresh } from 'next/cache'
import { hasLocale } from 'next-intl'
import { routing } from '@/i18n/routing'
import { getCurrentUser } from '@/lib/auth/current-user'
import { isId } from '@/lib/exercises/parse'
import { saveProblem } from '@/lib/exercises/save-problem'
import { searchKey } from '@/lib/exercises/search'
import type { SaveProblem, SaveResult } from '@/lib/exercises/types'
import { createServerSupabase } from '@/lib/supabase/server'
import { parseNewWorkout, parseWorkout, parseWorkoutItems, parseWorkoutText } from './parse'
import { exerciseColumns, toChoice } from './queries'
import type { ExerciseChoice } from './types'

const no = (reason: SaveProblem): { ok: false; reason: SaveProblem } => ({ ok: false, reason })

async function isStaff() {
  const user = await getCurrentUser()
  return user?.role === 'editor' || user?.role === 'admin'
}

function finish(
  data: { updated_at: string } | null,
  error: { code?: string; message: string } | null,
): SaveResult {
  if (error) return no(saveProblem(error))
  // No row matched: someone saved a newer version first.
  if (!data) return no('conflict')
  refresh()
  return { ok: true, updatedAt: data.updated_at }
}

export async function createWorkout(input: unknown): Promise<{ ok: true; id: string } | { ok: false; reason: SaveProblem }> {
  const workout = parseNewWorkout(input)
  if (!workout) return no('invalid')
  if (!(await isStaff())) return no('forbidden')
  const supabase = await createServerSupabase()
  const { data, error } = await supabase
    .from('workouts')
    .insert({ slug: workout.slug, level: workout.level, goal: workout.goal, body_area: workout.bodyArea })
    .select('id')
    .single()
  if (error) return no(saveProblem(error))
  return { ok: true, id: data.id }
}

export async function saveWorkout(input: unknown, expectedUpdatedAt: string): Promise<SaveResult> {
  const workout = parseWorkout(input)
  if (!workout || typeof expectedUpdatedAt !== 'string') return no('invalid')
  if (!(await isStaff())) return no('forbidden')
  const supabase = await createServerSupabase()
  const { data, error } = await supabase
    .from('workouts')
    .update({ slug: workout.slug, level: workout.level, goal: workout.goal, body_area: workout.bodyArea })
    .eq('id', workout.id)
    .eq('updated_at', expectedUpdatedAt)
    .select('updated_at')
    .maybeSingle()
  return finish(data, error)
}

export async function saveWorkoutItems(workoutId: string, input: unknown, expectedUpdatedAt: string): Promise<SaveResult> {
  const items = parseWorkoutItems(input)
  if (!isId(workoutId) || !items || typeof expectedUpdatedAt !== 'string') return no('invalid')
  if (!(await isStaff())) return no('forbidden')
  const supabase = await createServerSupabase()
  const { data, error } = await supabase.rpc('replace_workout_items', {
    workout: workoutId,
    expected: expectedUpdatedAt,
    items,
  })
  return finish(typeof data === 'string' ? { updated_at: data } : null, error)
}

export async function saveWorkoutText(input: unknown, expectedUpdatedAt: string | null): Promise<SaveResult> {
  const text = parseWorkoutText(input)
  if (!text || (expectedUpdatedAt !== null && typeof expectedUpdatedAt !== 'string')) return no('invalid')
  if (!(await isStaff())) return no('forbidden')
  const values = {
    title: text.title,
    description: text.description,
    review_status: text.reviewed ? 'reviewed' : 'draft',
  }
  const table = (await createServerSupabase()).from('workout_translations')
  const { data, error } = expectedUpdatedAt
    ? await table
        .update(values)
        .eq('workout_id', text.workoutId)
        .eq('language', text.language)
        .eq('updated_at', expectedUpdatedAt)
        .select('updated_at')
        .maybeSingle()
    : await table
        .insert({ ...values, workout_id: text.workoutId, language: text.language })
        .select('updated_at')
        .maybeSingle()
  return finish(data, error)
}

export async function setWorkoutPublished(id: string, published: boolean): Promise<SaveResult> {
  if (!isId(id) || typeof published !== 'boolean') return no('invalid')
  if (!(await isStaff())) return no('forbidden')
  const supabase = await createServerSupabase()
  const { data, error } = await supabase
    .from('workouts')
    .update({ status: published ? 'published' : 'draft' })
    .eq('id', id)
    .select('updated_at')
    .maybeSingle()
  return finish(data, error)
}

/** Up to 20 exercises for the builder, launch set first. Drafts are included and marked. */
export async function findExercises(query: unknown, locale: unknown): Promise<ExerciseChoice[]> {
  if (typeof query !== 'string' || query.length > 100 || !(await isStaff())) return []
  const key = searchKey(query)
  if (!key) return []
  const supabase = await createServerSupabase()
  const found = await supabase
    .from('exercise_overview')
    .select('id')
    .ilike('search', `%${key}%`)
    .order('for_launch', { ascending: false })
    .order('status', { ascending: false })
    .order('slug')
    .limit(20)
  if (found.error || found.data.length === 0) return []
  const ids = found.data.map((row) => row.id as string)
  const { data, error } = await supabase.from('exercises').select(exerciseColumns).in('id', ids)
  if (error) return []
  // Server Actions cannot read the page's language, so the page sends it.
  const language = hasLocale(routing.locales, locale) ? locale : 'en'
  const byId = new Map(data.map((row) => [row.id, toChoice(row as Parameters<typeof toChoice>[0], language)]))
  return ids.flatMap((id) => byId.get(id) ?? [])
}
