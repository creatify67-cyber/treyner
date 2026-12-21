import { addDays, daysBetween, weekdayOf } from './days'

/** What the sums need from a finished workout. */
export type DayLog = { id: string; localDate: string; durationSeconds: number; kcal: number }

/**
 * Consecutive days with a workout. A day that is not over does not end a streak, so without a
 * workout today it counts up to yesterday.
 */
export function streaks(days: Iterable<string>, today: string): { current: number; longest: number } {
  const active = new Set(days)
  let longest = 0
  for (const day of active) {
    if (active.has(addDays(day, -1))) continue
    let length = 1
    while (active.has(addDays(day, length))) length += 1
    longest = Math.max(longest, length)
  }
  // After a flight west the last workout can be dated tomorrow.
  const last = [1, 0, -1].map((offset) => addDays(today, offset)).find((day) => active.has(day))
  let current = 0
  if (last) while (active.has(addDays(last, -current))) current += 1
  return { current, longest }
}

export function totals(logs: readonly DayLog[]) {
  return {
    workouts: logs.length,
    seconds: logs.reduce((sum, log) => sum + log.durationSeconds, 0),
    // One decimal, as each log has, without the dust of adding decimals.
    kcal: Math.round(logs.reduce((sum, log) => sum + log.kcal, 0) * 10) / 10,
    activeDays: new Set(logs.map((log) => log.localDate)).size,
  }
}

export type Level = 0 | 1 | 2 | 3 | 4
export type DayCell = { day: string; workouts: number; minutes: number; level: Level }

const levelOf = (workouts: number, seconds: number): Level =>
  workouts === 0 ? 0 : seconds < 600 ? 1 : seconds < 1200 ? 2 : seconds < 1800 ? 3 : 4

/** One list of days per week, Monday first. The last week ends today. */
export function calendar(logs: readonly DayLog[], today: string, weeks = 53): DayCell[][] {
  const sums = new Map<string, { workouts: number; seconds: number }>()
  for (const { localDate, durationSeconds } of logs) {
    const sum = sums.get(localDate) ?? { workouts: 0, seconds: 0 }
    sums.set(localDate, { workouts: sum.workouts + 1, seconds: sum.seconds + durationSeconds })
  }
  const monday = addDays(today, -weekdayOf(today))
  return Array.from({ length: weeks }, (_, week) => {
    const first = addDays(monday, (week - weeks + 1) * 7)
    const length = Math.min(7, daysBetween(first, today) + 1)
    return Array.from({ length }, (_, index) => {
      const day = addDays(first, index)
      const { workouts, seconds } = sums.get(day) ?? { workouts: 0, seconds: 0 }
      return { day, workouts, minutes: Math.round(seconds / 60), level: levelOf(workouts, seconds) }
    })
  })
}
