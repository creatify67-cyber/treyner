import type { Locale } from '@/i18n/routing'
import type { ContentStatus } from '@/lib/exercises/types'
import type { Muscle } from '@/lib/import/types'
import type { ExerciseChoice, WorkoutText } from '@/lib/workouts/types'

export const MAX_LESSON = 5000

export type AdminLesson = {
  id: string
  slug: string
  position: number
  /** The moving figure, if it has one. */
  exercise: ExerciseChoice | null
  main_muscles: Muscle[]
  helper_muscles: Muscle[]
  status: ContentStatus
  updated_at: string
  translations: Partial<Record<Locale, WorkoutText>>
}
export type LessonRow = Pick<AdminLesson, 'id' | 'slug' | 'position' | 'status'> & { title: string | null }

export type PublicLesson = {
  id: string
  slug: string
  exercise_id: string | null
  main_muscles: Muscle[]
  helper_muscles: Muscle[]
  texts: Partial<Record<Locale, { title: string; body: string }>>
}
