import 'server-only'
import type { Locale } from '@/i18n/routing'
import { isId } from '@/lib/exercises/parse'
import type { ContentStatus, ExerciseSource, Tempo } from '@/lib/exercises/types'
import { createServerSupabase } from '@/lib/supabase/server'
import type { Workout, WorkoutRow, WorkoutText } from './types'

type Named = { language: Locale; name: string }

/** The name in this language, else English, else the address. */
export const pickName = (texts: Named[], locale: Locale, fallback: string) =>
  (texts.find((text) => text.language === locale) ?? texts.find((text) => text.language === 'en'))?.name ?? fallback

type StoredExercise = {
  id: string
  slug: string
  status: ContentStatus
  art_source: ExerciseSource | null
  art_frames: string[]
  tempo: Tempo
  exercise_translations: Named[]
}

export const exerciseColumns =
  'id, slug, status, art_source, art_frames, tempo, exercise_translations (language, name)'

export const toChoice = ({ exercise_translations, ...exercise }: StoredExercise, locale: Locale) => ({
  ...exercise,
  name: pickName(exercise_translations, locale, exercise.slug),
})

export async function listAdminWorkouts(locale: Locale): Promise<WorkoutRow[]> {
  const supabase = await createServerSupabase()
  const { data, error } = await supabase
    .from('workouts')
    .select('id, slug, level, goal, status, workout_translations (language, title), workout_items (count)')
    .is('deleted_at', null)
    .order('updated_at', { ascending: false })
    .overrideTypes<
      (Omit<WorkoutRow, 'title' | 'exercise_count'> & {
        workout_translations: { language: Locale; title: string }[]
        workout_items: { count: number }[]
      })[],
      { merge: false }
    >()
  if (error) throw new Error(`Could not load workouts: ${error.message}`)
  return data.map(({ workout_translations, workout_items, ...row }) => ({
    ...row,
    title: pickName(workout_translations.map(({ language, title }) => ({ language, name: title })), locale, '') || null,
    exercise_count: workout_items[0]?.count ?? 0,
  }))
}

type StoredWorkout = Omit<Workout, 'items' | 'translations'> & {
  workout_translations: WorkoutText[]
  workout_items: {
    position: number
    reps: number | null
    seconds: number | null
    rest_seconds: number
    exercises: StoredExercise
  }[]
}

export async function getWorkout(id: string, locale: Locale): Promise<Workout | null> {
  if (!isId(id)) return null
  const supabase = await createServerSupabase()
  const { data, error } = await supabase
    .from('workouts')
    .select(
      `id, slug, level, goal, body_area, status, updated_at,
       workout_translations (language, title, description, review_status, updated_at),
       workout_items (position, reps, seconds, rest_seconds, exercises (${exerciseColumns}))`,
    )
    .eq('id', id)
    .is('deleted_at', null)
    .order('position', { referencedTable: 'workout_items' })
    .maybeSingle()
    .overrideTypes<StoredWorkout, { merge: false }>()
  if (error) throw new Error(`Could not load the workout: ${error.message}`)
  if (!data) return null

  const { workout_translations, workout_items, ...workout } = data
  return {
    ...workout,
    translations: Object.fromEntries(workout_translations.map((text) => [text.language, text])),
    items: workout_items.map((item) => ({
      exerciseId: item.exercises.id,
      reps: item.reps,
      seconds: item.seconds,
      restSeconds: item.rest_seconds,
      exercise: toChoice(item.exercises, locale),
    })),
  }
}
