import { summary, type PlayerState } from '@/lib/player/machine'
import { localDate } from '@/lib/player/local-date'
import type { WorkoutLog } from './types'

type Source = {
  workout: { id: string; title: string }
  player: PlayerState
  logId: string
  weightKg?: number
  /** The phone's time zone unless told otherwise. */
  timeZone?: string
}

/** The record of a finished workout, within the database's limits even if it was left open for days. */
export function buildLog({ workout, player, logId, weightKg, timeZone }: Source): WorkoutLog {
  const { durationSeconds, kcal, exercises } = summary(player, weightKg)
  const startedAt = new Date(player.startedAt)
  return {
    id: logId,
    workoutId: workout.id,
    title: workout.title,
    startedAt: startedAt.toISOString(),
    localDate: localDate(startedAt, timeZone),
    durationSeconds: Math.min(durationSeconds, 86_400),
    kcal: Math.min(kcal, 9_999.9),
    exercises: exercises.map(({ position, exerciseId, repsDone, secondsDone, skipped }) => ({
      position,
      exerciseId,
      repsDone,
      secondsDone: secondsDone === null ? null : Math.min(secondsDone, 86_400),
      skipped,
    })),
  }
}
