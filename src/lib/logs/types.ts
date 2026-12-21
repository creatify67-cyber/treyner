import type { Muscle } from '@/lib/import/types'

export type ExerciseLog = {
  position: number
  exerciseId: string
  repsDone: number | null
  secondsDone: number | null
  skipped: boolean
}

/** A finished workout. The id is made on the phone, so sending it twice saves it once. */
export type WorkoutLog = {
  id: string
  workoutId: string | null
  title: string
  startedAt: string
  /** The phone's own calendar day when the workout started. */
  localDate: string
  durationSeconds: number
  kcal: number
  exercises: ExerciseLog[]
}

/** Who a log on this phone belongs to: a user id, or GUEST until someone signs in. */
export const GUEST = 'guest'

export type LocalLog = WorkoutLog & {
  owner: string
  synced: boolean
  /** The muscles of each exercise done, for the Progress page before the account has the log. Never sent. */
  muscles?: { main: Muscle[]; helpers: Muscle[] }[]
}

export type HistoryRow = Pick<WorkoutLog, 'id' | 'title' | 'startedAt' | 'localDate' | 'durationSeconds' | 'kcal'>
