import type { DayLog } from '@/lib/progress/stats'

export const log = (localDate: string, minutes: number, kcal = 0): DayLog => ({
  id: crypto.randomUUID(),
  localDate,
  durationSeconds: minutes * 60,
  kcal,
})

/** The day the dataset is read on. */
export const datasetToday = '2026-12-21'

/**
 * Fourteen workouts over six weeks. Worked out by hand:
 *   Nov 9-10          2 days in a row
 *   Nov 16-20         5 days in a row (the longest), two workouts on the 18th
 *   Nov 27
 *   Dec 1
 *   Dec 18, 19, 20    3 days in a row, two workouts on the 20th
 * 12 different days, 14 workouts, 280 minutes, 1,400.5 kcal.
 */
export const dataset: DayLog[] = [
  log('2026-11-09', 9, 40),
  log('2026-11-10', 10, 50),
  log('2026-11-16', 19, 90),
  log('2026-11-17', 20, 100),
  log('2026-11-18', 15, 75),
  log('2026-11-18', 14, 70),
  log('2026-11-19', 30, 150),
  log('2026-11-20', 25, 125),
  log('2026-11-27', 40, 200.5),
  log('2026-12-01', 8, 40),
  log('2026-12-18', 20, 100),
  log('2026-12-19', 30, 160),
  log('2026-12-20', 10, 50),
  log('2026-12-20', 30, 150),
]
