import { hasLocale } from 'next-intl'
import { routing } from '@/i18n/routing'
import { isId } from '@/lib/exercises/parse'
import type { Level } from '@/lib/import/types'
import {
  bodyAreas,
  goals,
  MAX_ITEMS,
  type BodyArea,
  type Goal,
  type NewWorkoutInput,
  type WorkoutInput,
  type WorkoutItemInput,
  type WorkoutTextInput,
} from './types'

// Server Actions can be called by anyone with any data, so nothing is taken on trust.

type Fields = Record<string, unknown>
export const isRecord = (value: unknown): value is Fields =>
  typeof value === 'object' && value !== null && !Array.isArray(value)
const isWhole = (value: unknown, min: number, max: number): value is number =>
  typeof value === 'number' && Number.isInteger(value) && value >= min && value <= max
export const isLevel = (value: unknown): value is Level =>
  value === 'beginner' || value === 'intermediate' || value === 'advanced'
const isGoal = (value: unknown): value is Goal => goals.includes(value as Goal)
const isBodyArea = (value: unknown): value is BodyArea => bodyAreas.includes(value as BodyArea)

/** Lower case words joined by dashes, as the database requires. */
export const toSlug = (value: string) =>
  value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')

export function parseNewWorkout(value: unknown): NewWorkoutInput | null {
  if (!isRecord(value) || typeof value.slug !== 'string' || value.slug.length > 200) return null
  const slug = toSlug(value.slug)
  const { level, goal, bodyArea } = value
  if (!slug || slug.length > 80 || !isLevel(level) || !isGoal(goal) || !isBodyArea(bodyArea)) return null
  return { slug, level, goal, bodyArea }
}

export function parseWorkout(value: unknown): WorkoutInput | null {
  if (!isRecord(value) || !isId(value.id)) return null
  const fields = parseNewWorkout(value)
  return fields && { id: value.id, ...fields }
}

function parseItem(value: unknown): WorkoutItemInput | null {
  if (!isRecord(value)) return null
  const { exerciseId, reps, seconds, restSeconds } = value
  const counted = isWhole(reps, 1, 100) && seconds === null
  const timed = isWhole(seconds, 5, 600) && reps === null
  if (!isId(exerciseId) || !(counted || timed) || !isWhole(restSeconds, 0, 300)) return null
  return { exerciseId, reps: reps as number | null, seconds: seconds as number | null, restSeconds }
}

export function parseWorkoutItems(value: unknown): WorkoutItemInput[] | null {
  if (!Array.isArray(value) || value.length > MAX_ITEMS) return null
  const items = value.map(parseItem)
  return items.every((item) => item !== null) ? (items as WorkoutItemInput[]) : null
}

/** A title and some text in one language, the same for every kind of content. */
export function parseTitleText(value: unknown, maxText: number): Omit<WorkoutTextInput, 'workoutId'> | null {
  if (!isRecord(value)) return null
  const { language, title, description, reviewed } = value
  if (
    !hasLocale(routing.locales, language) ||
    typeof title !== 'string' ||
    !title.trim() ||
    title.trim().length > 120 ||
    !(description === null || (typeof description === 'string' && description.length <= maxText)) ||
    typeof reviewed !== 'boolean'
  ) {
    return null
  }
  return { language, title: title.trim(), description: description?.trim() || null, reviewed }
}

export function parseWorkoutText(value: unknown): WorkoutTextInput | null {
  const text = parseTitleText(value, 1000)
  return text && isRecord(value) && isId(value.workoutId) ? { workoutId: value.workoutId, ...text } : null
}
