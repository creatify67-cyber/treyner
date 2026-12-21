import type { Locale } from '@/i18n/routing'
import type { ExerciseSource, Tempo } from '@/lib/exercises/types'
import type { Level, Muscle } from '@/lib/import/types'
import type { PlanKind } from '@/lib/plans/types'
import type { BodyArea, Goal } from '@/lib/workouts/types'

export type ExerciseTexts = {
  name: string
  instructions: string[]
  cues: string[]
  common_mistake: string | null
  breathing_cue: string | null
  phase_labels: string[]
}

/** A published exercise with its reviewed text, as everyone sees it. */
export type PublicExercise = {
  id: string
  slug: string
  level: Level | null
  equipment: string[]
  primary_muscles: Muscle[]
  secondary_muscles: Muscle[]
  met: number | null
  art_source: ExerciseSource
  art_frames: string[]
  tempo: Tempo
  texts: Partial<Record<Locale, ExerciseTexts>>
  /** Names in every language and the address, made comparable with searchKey. */
  search: string
}

/** A published plan or challenge: a workout id for each day, null for rest. */
export type PublicPlan = {
  id: string
  slug: string
  kind: PlanKind
  level: Level
  featured: boolean
  texts: Partial<Record<Locale, WorkoutTexts>>
  days: (string | null)[]
}

export type WorkoutTexts = { title: string; description: string | null }
export type PublicWorkoutItem = { exercise_id: string; reps: number | null; seconds: number | null; rest_seconds: number }

/** A published workout, with totals worked out from its exercises. */
export type PublicWorkout = {
  id: string
  slug: string
  level: Level
  goal: Goal
  body_area: BodyArea
  duration_seconds: number
  equipment: string[]
  primary_muscles: Muscle[]
  /** The first exercise's effort position. */
  cover: { source: ExerciseSource; frame: string } | null
  texts: Partial<Record<Locale, WorkoutTexts>>
  items: PublicWorkoutItem[]
  search: string
}
