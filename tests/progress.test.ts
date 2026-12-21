import { describe, expect, test } from 'vitest'
import { addDays, daysBetween, weekdayOf } from '@/lib/progress/days'
import { muscleScores, type Trained } from '@/lib/progress/muscles'
import { calendar, streaks, totals, type DayLog } from '@/lib/progress/stats'

const log = (localDate: string, minutes: number, kcal = 0): DayLog => ({
  id: crypto.randomUUID(),
  localDate,
  durationSeconds: minutes * 60,
  kcal,
})

/**
 * Fourteen workouts over six weeks. Worked out by hand:
 *   Nov 9-10          2 days in a row
 *   Nov 16-20         5 days in a row (the longest), two workouts on the 18th
 *   Nov 27
 *   Dec 1
 *   Dec 18, 19, 20    3 days in a row, two workouts on the 20th
 * 12 different days, 14 workouts, 280 minutes, 1,400.5 kcal.
 */
const dataset: DayLog[] = [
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
const days = dataset.map((item) => item.localDate)

describe('days', () => {
  test('adding days crosses months, years and leap days', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01')
    expect(addDays('2028-02-28', 1)).toBe('2028-02-29')
    expect(addDays('2027-03-01', -1)).toBe('2027-02-28')
    expect(daysBetween('2026-12-25', '2027-01-04')).toBe(10)
  })
  test('weeks begin on Monday', () => {
    expect(weekdayOf('2026-12-21')).toBe(0)
    expect(weekdayOf('2026-12-20')).toBe(6)
  })
})

describe('streaks', () => {
  test('no workout yet today: the streak up to yesterday still stands', () => {
    expect(streaks(days, '2026-12-21')).toEqual({ current: 3, longest: 5 })
  })
  test("today's workout counts, and two in a day count once", () => {
    expect(streaks(days, '2026-12-20')).toEqual({ current: 3, longest: 5 })
    expect(streaks([...days, '2026-12-21'], '2026-12-21')).toEqual({ current: 4, longest: 5 })
  })
  test('a whole day without a workout ends it', () => {
    expect(streaks(days, '2026-12-22')).toEqual({ current: 0, longest: 5 })
  })
  test('a streak runs over the new year', () => {
    expect(streaks(['2026-12-30', '2026-12-31', '2027-01-01'], '2027-01-01')).toEqual({ current: 3, longest: 3 })
  })
  test('a workout dated tomorrow, after flying west, still counts', () => {
    expect(streaks(['2026-12-20', '2026-12-21', '2026-12-22'], '2026-12-21')).toEqual({ current: 3, longest: 3 })
  })
  test('nothing yet', () => {
    expect(streaks([], '2026-12-21')).toEqual({ current: 0, longest: 0 })
  })
})

test('totals match the dataset', () => {
  expect(totals(dataset)).toEqual({ workouts: 14, seconds: 280 * 60, kcal: 1400.5, activeDays: 12 })
  expect(totals([])).toEqual({ workouts: 0, seconds: 0, kcal: 0, activeDays: 0 })
})

describe('calendar', () => {
  const weeks = calendar(dataset, '2026-12-21')
  const cells = new Map(weeks.flat().map((cell) => [cell.day, cell]))

  test('53 weeks, Monday first, and nothing after today', () => {
    expect(weeks).toHaveLength(53)
    expect(weeks.at(-1)!.map((cell) => cell.day)).toEqual(['2026-12-21'])
    expect(weeks[0][0].day).toBe('2025-12-22')
    for (const week of weeks.slice(0, -1)) {
      expect(week).toHaveLength(7)
      expect(weekdayOf(week[0].day)).toBe(0)
    }
  })
  test('a day adds up its workouts', () => {
    expect(cells.get('2026-11-18')).toEqual({ day: '2026-11-18', workouts: 2, minutes: 29, level: 3 })
    expect(cells.get('2026-12-20')).toEqual({ day: '2026-12-20', workouts: 2, minutes: 40, level: 4 })
    expect(cells.get('2026-12-21')).toEqual({ day: '2026-12-21', workouts: 0, minutes: 0, level: 0 })
  })
  test('levels change at 10, 20 and 30 minutes', () => {
    const level = (day: string) => cells.get(day)!.level
    expect([level('2026-11-09'), level('2026-11-10'), level('2026-11-16'), level('2026-11-17'), level('2026-11-19')]).toEqual([1, 2, 2, 3, 4])
  })
  test('a workout shorter than half a minute still colours its day', () => {
    expect(calendar([log('2026-12-21', 0.3)], '2026-12-21').at(-1)![0]).toMatchObject({ workouts: 1, minutes: 0, level: 1 })
  })
})

describe('muscles of the last 7 days', () => {
  const trained = (localDate: string, main: Trained['main'], helpers: Trained['helpers'] = []): Trained => ({
    logId: 'x',
    localDate,
    main,
    helpers,
  })
  test('today and the six days before it count, main muscles for 1 and helpers for a half', () => {
    const list = [
      trained('2026-12-14', ['quads']), // eight days counting today: too old
      trained('2026-12-15', ['chest'], ['triceps']),
      trained('2026-12-18', ['chest'], ['triceps', 'front-delts']),
      trained('2026-12-21', ['triceps'], ['chest']),
    ]
    expect(muscleScores(list, '2026-12-21')).toEqual([
      { muscle: 'chest', score: 2.5, level: 2 },
      { muscle: 'triceps', score: 2, level: 2 },
      { muscle: 'front-delts', score: 0.5, level: 1 },
    ])
  })
  test('levels change at 2, 4 and 7', () => {
    const times = (count: number) => muscleScores(Array.from({ length: count }, () => trained('2026-12-21', ['abs'])), '2026-12-21')[0].level
    expect([1, 2, 3, 4, 6, 7].map(times)).toEqual([1, 2, 2, 3, 3, 4])
  })
  test('nothing trained', () => {
    expect(muscleScores([], '2026-12-21')).toEqual([])
  })
})
