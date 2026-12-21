import type { Tempo } from '@/lib/exercises/types'

type Timed = { reps: number | null; seconds: number | null; restSeconds: number; tempo: Tempo }

/** Seconds for one exercise: its time, or its reps at its tempo. */
export const effortSeconds = ({ reps, seconds, tempo }: Omit<Timed, 'restSeconds'>) =>
  seconds ?? (reps ?? 0) * (tempo.down + tempo.hold + tempo.up)

/** The whole workout, as the library's `workout_catalog` counts it: no rest after the last exercise. */
export function workoutDuration(items: readonly Timed[]): number {
  const total = items.reduce(
    (sum, item, index) => sum + effortSeconds(item) + (index < items.length - 1 ? item.restSeconds : 0),
    0,
  )
  return Math.round(total)
}
