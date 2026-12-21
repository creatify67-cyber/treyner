import type { Locale } from '@/i18n/routing'
import type { ContentStatus, ExerciseSource, Tempo } from '@/lib/exercises/types'
import type { Level } from '@/lib/import/types'

export const goals = ['build-muscle', 'lose-weight', 'stay-fit', 'mobility'] as const
export const bodyAreas = ['full-body', 'upper', 'lower', 'core'] as const
export type Goal = (typeof goals)[number]
export type BodyArea = (typeof bodyAreas)[number]

export const MAX_ITEMS = 40

export type NewWorkoutInput = { slug: string; level: Level; goal: Goal; bodyArea: BodyArea }
export type WorkoutInput = NewWorkoutInput & { id: string }

/** One exercise in a workout: counted in reps or in seconds, never both. */
export type WorkoutItemInput = { exerciseId: string; reps: number | null; seconds: number | null; restSeconds: number }

export type WorkoutTextInput = {
  workoutId: string
  language: Locale
  title: string
  description: string | null
  reviewed: boolean
}

export type WorkoutText = {
  language: Locale
  title: string
  description: string | null
  review_status: 'draft' | 'reviewed'
  updated_at: string
}

/** An exercise as the builder shows it. */
export type ExerciseChoice = {
  id: string
  slug: string
  name: string
  status: ContentStatus
  art_source: ExerciseSource | null
  art_frames: string[]
  tempo: Tempo
}

export type WorkoutItem = WorkoutItemInput & { exercise: ExerciseChoice }

export type Workout = {
  id: string
  slug: string
  level: Level
  goal: Goal
  body_area: BodyArea
  status: ContentStatus
  updated_at: string
  items: WorkoutItem[]
  translations: Partial<Record<Locale, WorkoutText>>
}

export type WorkoutRow = {
  id: string
  slug: string
  level: Level
  goal: Goal
  status: ContentStatus
  title: string | null
  exercise_count: number
}
