import { isId } from '@/lib/exercises/parse'
import { isLevel, isRecord, parseWorkoutText, toSlug } from '@/lib/workouts/parse'
import type { NewPlanInput, PlanInput } from './admin-types'
import { MAX_DAYS, planKinds, type PlanKind } from './types'

// Server Actions can be called by anyone with any data, so nothing is taken on trust.

export function parseNewPlan(value: unknown): NewPlanInput | null {
  if (!isRecord(value) || typeof value.slug !== 'string' || value.slug.length > 200) return null
  const slug = toSlug(value.slug)
  const { kind, level } = value
  if (!slug || slug.length > 80 || !planKinds.includes(kind as PlanKind) || !isLevel(level)) return null
  return { slug, kind: kind as PlanKind, level }
}

export function parsePlan(value: unknown): PlanInput | null {
  if (!isRecord(value) || !isId(value.id) || typeof value.featured !== 'boolean') return null
  const fields = parseNewPlan(value)
  return fields && { id: value.id, featured: value.featured, ...fields }
}

/** A workout id for each day, null for rest. */
export function parsePlanDays(value: unknown): (string | null)[] | null {
  if (!Array.isArray(value) || value.length < 1 || value.length > MAX_DAYS) return null
  return value.every((day) => day === null || isId(day)) ? value : null
}

/** Title and description follow the same rules as a workout's. */
export function parsePlanText(value: unknown) {
  const text = isRecord(value) ? parseWorkoutText({ ...value, workoutId: value.planId }) : null
  if (!text) return null
  const { workoutId: planId, ...rest } = text
  return { planId, ...rest }
}
