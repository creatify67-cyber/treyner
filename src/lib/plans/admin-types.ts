import type { Locale } from '@/i18n/routing'
import type { ContentStatus } from '@/lib/exercises/types'
import type { Level } from '@/lib/import/types'
import type { WorkoutText } from '@/lib/workouts/types'
import type { PlanKind } from './types'

export type NewPlanInput = { slug: string; kind: PlanKind; level: Level }
export type PlanInput = NewPlanInput & { id: string; featured: boolean }

/** A plan as editors see it. */
export type AdminPlan = {
  id: string
  slug: string
  kind: PlanKind
  level: Level
  featured: boolean
  status: ContentStatus
  updated_at: string
  days: (string | null)[]
  translations: Partial<Record<Locale, WorkoutText>>
}
export type PlanRow = Pick<AdminPlan, 'id' | 'slug' | 'kind' | 'level' | 'featured' | 'status'> & { title: string | null; day_count: number }
