import 'server-only'
import { cache } from 'react'
import type { Locale } from '@/i18n/routing'
import type { ExerciseSource, Tempo } from '@/lib/exercises/types'
import { searchKey } from '@/lib/exercises/search'
import type { Level, Muscle } from '@/lib/import/types'
import { workoutDuration } from '@/lib/workouts/duration'
import type { BodyArea, Goal } from '@/lib/workouts/types'
import { visitorSupabase } from './client'
import type { ExerciseTexts, PublicExercise, PublicPlan, PublicWorkout, WorkoutTexts } from './types'

// Not cached across requests yet: scripts and the SQL editor change content without telling the app.

const exerciseColumns = `id, slug, level, equipment, primary_muscles, secondary_muscles, met, art_source, art_frames, tempo,
  exercise_translations (language, name, instructions, cues, common_mistake, breathing_cue, phase_labels)`

type StoredExercise = Omit<PublicExercise, 'texts' | 'search' | 'art_source'> & {
  art_source: ExerciseSource | null
  exercise_translations: (ExerciseTexts & { language: Locale })[]
}

const toExercise = ({ exercise_translations, art_source, ...row }: StoredExercise): PublicExercise => ({
  ...row,
  art_source: art_source ?? 'treyner',
  texts: Object.fromEntries(exercise_translations.map(({ language, ...text }) => [language, text])),
  search: searchKey([...exercise_translations.map((text) => text.name), row.slug].join(' ')),
})

/** Every published exercise. Page by page, since the server returns at most 1,000 rows at once. */
export const listPublicExercises = cache(async (): Promise<PublicExercise[]> => {
  const db = await visitorSupabase()
  if (!db) return []
  const rows: StoredExercise[] = []
  for (let from = 0; ; from += 1000) {
    const { data, error } = await db
      .from('exercises')
      .select(exerciseColumns)
      .eq('status', 'published')
      .is('deleted_at', null)
      .order('slug')
      .range(from, from + 999)
      .overrideTypes<StoredExercise[], { merge: false }>()
    if (error) throw new Error(`Could not load exercises: ${error.message}`)
    rows.push(...data)
    if (data.length < 1000) return rows.map(toExercise)
  }
})

async function publicExercise(column: 'id' | 'slug', value: string): Promise<PublicExercise | null> {
  const db = await visitorSupabase()
  if (!db || value.length > 200) return null
  const { data, error } = await db
    .from('exercises')
    .select(exerciseColumns)
    .eq(column, value)
    .eq('status', 'published')
    .is('deleted_at', null)
    .maybeSingle()
    .overrideTypes<StoredExercise, { merge: false }>()
  if (error) throw new Error(`Could not load the exercise: ${error.message}`)
  return data && toExercise(data)
}

export const getPublicExercise = cache((slug: string) => publicExercise('slug', slug))
export const getPublicExerciseById = cache((id: string) => publicExercise('id', id))

type StoredWorkout = {
  id: string
  slug: string
  level: Level
  goal: Goal
  body_area: BodyArea
  workout_translations: (WorkoutTexts & { language: Locale })[]
  workout_items: {
    exercise_id: string
    reps: number | null
    seconds: number | null
    rest_seconds: number
    exercises: { tempo: Tempo; equipment: string[]; primary_muscles: Muscle[]; art_source: ExerciseSource | null; art_frames: string[] }
  }[]
}

const workoutColumns = `id, slug, level, goal, body_area,
  workout_translations (language, title, description),
  workout_items (position, exercise_id, reps, seconds, rest_seconds,
    exercises (tempo, equipment, primary_muscles, art_source, art_frames))`

const union = <T extends string>(lists: T[][]) => [...new Set(lists.flat())].sort()

function toWorkout({ workout_translations, workout_items, ...row }: StoredWorkout): PublicWorkout {
  const first = workout_items[0]?.exercises
  const frame = first?.art_frames.at(-1)
  return {
    ...row,
    duration_seconds: workoutDuration(
      workout_items.map((item) => ({ ...item, restSeconds: item.rest_seconds, tempo: item.exercises.tempo })),
    ),
    equipment: union(workout_items.map((item) => item.exercises.equipment)),
    primary_muscles: union(workout_items.map((item) => item.exercises.primary_muscles)),
    cover: first && frame ? { source: first.art_source ?? 'treyner', frame } : null,
    texts: Object.fromEntries(workout_translations.map(({ language, ...text }) => [language, text])),
    items: workout_items.map(({ exercise_id, reps, seconds, rest_seconds }) => ({ exercise_id, reps, seconds, rest_seconds })),
    search: searchKey([...workout_translations.map((text) => text.title), row.slug].join(' ')),
  }
}

const workouts = async (slug?: string) => {
  const db = await visitorSupabase()
  if (!db) return []
  let query = db.from('workouts').select(workoutColumns).eq('status', 'published').is('deleted_at', null)
  if (slug) query = query.eq('slug', slug)
  const { data, error } = await query
    .order('slug')
    .order('position', { referencedTable: 'workout_items' })
    .limit(1000)
    .overrideTypes<StoredWorkout[], { merge: false }>()
  if (error) throw new Error(`Could not load workouts: ${error.message}`)
  return data.map(toWorkout)
}

export const listPublicWorkouts = cache(() => workouts())

/** A published workout and its exercises in order. */
export const getPublicWorkout = cache(
  async (slug: string): Promise<{ workout: PublicWorkout; exercises: PublicExercise[] } | null> => {
    if (slug.length > 200) return null
    const [workout] = await workouts(slug)
    if (!workout) return null
    const db = await visitorSupabase()
    const ids = [...new Set(workout.items.map((item) => item.exercise_id))]
    const { data, error } = await db!
      .from('exercises')
      .select(exerciseColumns)
      .in('id', ids)
      .overrideTypes<StoredExercise[], { merge: false }>()
    if (error) throw new Error(`Could not load the exercises: ${error.message}`)
    const byId = new Map(data.map((row) => [row.id, toExercise(row)]))
    const exercises = workout.items.flatMap((item) => byId.get(item.exercise_id) ?? [])
    // An exercise taken offline since: the workout is offline too, a moment later.
    return exercises.length === workout.items.length ? { workout, exercises } : null
  },
)

type StoredPlan = Omit<PublicPlan, 'texts' | 'days'> & {
  plan_translations: (WorkoutTexts & { language: Locale })[]
  plan_days: { workout_id: string | null }[]
}

const plans = async (slug?: string): Promise<PublicPlan[]> => {
  const db = await visitorSupabase()
  if (!db) return []
  let query = db
    .from('plans')
    .select('id, slug, kind, level, featured, plan_translations (language, title, description), plan_days (day, workout_id)')
    .eq('status', 'published')
    .is('deleted_at', null)
  if (slug) query = query.eq('slug', slug)
  const { data, error } = await query
    .order('slug')
    .order('day', { referencedTable: 'plan_days' })
    .limit(1000)
    .overrideTypes<StoredPlan[], { merge: false }>()
  if (error) throw new Error(`Could not load plans: ${error.message}`)
  return data.map(({ plan_translations, plan_days, ...row }) => ({
    ...row,
    texts: Object.fromEntries(plan_translations.map(({ language, ...text }) => [language, text])),
    days: plan_days.map((day) => day.workout_id),
  }))
}

export const listPublicPlans = cache(() => plans())
export const getPublicPlan = cache(async (slug: string) => (slug.length > 200 ? null : ((await plans(slug))[0] ?? null)))
