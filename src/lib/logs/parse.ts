import { isId } from '@/lib/exercises/parse'
import type { ExerciseLog, WorkoutLog } from './types'

// The phone sends these, so nothing is taken on trust. The database checks them again.

type Fields = Record<string, unknown>
const isRecord = (value: unknown): value is Fields => typeof value === 'object' && value !== null && !Array.isArray(value)
const isNumber = (value: unknown, min: number, max: number, whole = false): value is number =>
  typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max && (!whole || Number.isInteger(value))
const orNull = <T>(value: unknown, check: (value: unknown) => value is T): value is T | null => value === null || check(value)
const isIsoTime = (value: unknown): value is string =>
  typeof value === 'string' && value.length <= 40 && /^\d{4}-\d{2}-\d{2}T/.test(value) && !Number.isNaN(Date.parse(value))

export const MAX_LOGS = 50

function parseExerciseLog(value: unknown): ExerciseLog | null {
  if (!isRecord(value)) return null
  const { position, exerciseId, repsDone, secondsDone, skipped } = value
  if (
    !isNumber(position, 0, 99, true) ||
    !isId(exerciseId) ||
    !orNull(repsDone, (item): item is number => isNumber(item, 0, 1000, true)) ||
    !orNull(secondsDone, (item): item is number => isNumber(item, 0, 86_400, true)) ||
    typeof skipped !== 'boolean'
  ) {
    return null
  }
  return { position, exerciseId, repsDone, secondsDone, skipped }
}

function parseWorkoutLog(value: unknown): WorkoutLog | null {
  if (!isRecord(value)) return null
  const { id, workoutId, title, startedAt, localDate, durationSeconds, kcal, exercises } = value
  if (
    !isId(id) ||
    !orNull(workoutId, isId) ||
    typeof title !== 'string' ||
    !title.trim() ||
    title.length > 120 ||
    !isIsoTime(startedAt) ||
    typeof localDate !== 'string' ||
    !/^\d{4}-\d{2}-\d{2}$/.test(localDate) ||
    !isNumber(durationSeconds, 0, 86_400, true) ||
    !isNumber(kcal, 0, 9_999.9) ||
    !Array.isArray(exercises) ||
    exercises.length > 100
  ) {
    return null
  }
  const parsed = exercises.map(parseExerciseLog)
  if (parsed.some((exercise) => exercise === null)) return null
  return { id, workoutId, title, startedAt, localDate, durationSeconds, kcal, exercises: parsed as ExerciseLog[] }
}

export function parseWorkoutLogs(value: unknown): WorkoutLog[] | null {
  if (!Array.isArray(value) || value.length > MAX_LOGS) return null
  const logs = value.map(parseWorkoutLog)
  return logs.every((log) => log !== null) ? (logs as WorkoutLog[]) : null
}
