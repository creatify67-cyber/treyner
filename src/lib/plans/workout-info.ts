import type { Locale } from '@/i18n/routing'
import { pickText } from '@/lib/content/filters'
import type { PublicWorkout } from '@/lib/content/types'

/** What plans show and need of a workout, in one language: far less than the whole of it. */
export type PlanWorkout = Pick<PublicWorkout, 'id' | 'slug' | 'level' | 'goal' | 'body_area' | 'equipment' | 'cover' | 'duration_seconds'> & {
  title: string
}

export const toPlanWorkout = (workout: PublicWorkout, locale: Locale): PlanWorkout => ({
  id: workout.id,
  slug: workout.slug,
  level: workout.level,
  goal: workout.goal,
  body_area: workout.body_area,
  equipment: workout.equipment,
  cover: workout.cover,
  duration_seconds: workout.duration_seconds,
  title: pickText(workout.texts, locale)?.title ?? workout.slug,
})
