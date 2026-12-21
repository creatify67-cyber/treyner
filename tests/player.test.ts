import { describe, expect, test } from 'vitest'
import { estimateKcal } from '@/lib/player/kcal'
import { localDate } from '@/lib/player/local-date'
import { beepsDue, buildSteps, reduce, start, summary, view, type PlayerItem } from '@/lib/player/machine'
import { empty, update } from '@/lib/player/model'

const tempo = { down: 1, hold: 1, up: 1 }
const timed = (seconds: number, restSeconds = 10, met: number | null = 8): PlayerItem => ({
  exerciseId: `t${seconds}`,
  reps: null,
  seconds,
  restSeconds,
  met,
  tempo,
})
const counted = (reps: number, restSeconds = 10): PlayerItem => ({ exerciseId: `r${reps}`, reps, seconds: null, restSeconds, met: 4, tempo })

const s = (seconds: number) => seconds * 1000
const kinds = (items: PlayerItem[]) => buildSteps(items).map((step) => (step.kind === 'rest' ? `rest${step.seconds}` : step.kind))

test('steps: get ready, exercise, rest, exercise, and no rest at the end', () => {
  expect(kinds([timed(30, 15), counted(10, 20)])).toEqual(['ready', 'exercise', 'rest15', 'exercise'])
  expect(kinds([timed(30, 0), timed(20)])).toEqual(['ready', 'exercise', 'exercise'])
})

test('a timed exercise ends by itself and the rest starts', () => {
  let state = start([timed(30, 15), timed(20)], 0)
  state = reduce(state, { type: 'tick', now: s(5) })
  expect(view(state, s(5)).step.kind).toBe('exercise')
  state = reduce(state, { type: 'tick', now: s(35) })
  expect(view(state, s(35))).toMatchObject({ step: { kind: 'rest' }, remaining: 15 })
})

test('a reps exercise waits for done', () => {
  let state = start([counted(10), timed(20)], 0)
  state = reduce(state, { type: 'tick', now: s(500) })
  expect(view(state, s(500))).toMatchObject({ step: { kind: 'exercise' }, remaining: null })
  state = reduce(state, { type: 'done', now: s(530) })
  expect(view(state, s(530)).step.kind).toBe('rest')
})

test('pause stops the clock; resume continues from the same second', () => {
  let state = start([timed(30)], 0)
  state = reduce(state, { type: 'tick', now: s(15) })
  expect(view(state, s(15)).remaining).toBe(20)
  state = reduce(state, { type: 'pause', now: s(15) })
  state = reduce(state, { type: 'tick', now: s(300) })
  expect(view(state, s(300))).toMatchObject({ paused: true, remaining: 20 })
  state = reduce(state, { type: 'resume', now: s(300) })
  expect(view(state, s(310)).remaining).toBe(10)
})

test('a long gap between ticks finishes the steps that ran out instead of freezing', () => {
  let state = start([timed(30, 15), counted(10), timed(20)], 0)
  // The phone slept through get ready, the first exercise and its rest.
  state = reduce(state, { type: 'tick', now: s(120) })
  expect(view(state, s(120))).toMatchObject({ step: { kind: 'exercise', item: 1 }, remaining: null })
  expect(summary(state).exercises[0]).toMatchObject({ secondsDone: 30, skipped: false })
})

test('+20 s adds to the current rest only', () => {
  let state = start([timed(30, 15), timed(20, 15), timed(10)], 0)
  state = reduce(state, { type: 'addRest', now: s(10) })
  expect(view(state, s(10)).remaining).toBe(25)
  state = reduce(state, { type: 'tick', now: s(40) })
  state = reduce(state, { type: 'addRest', now: s(40) })
  expect(view(state, s(40))).toMatchObject({ step: { kind: 'rest' }, remaining: 30 })
  state = reduce(state, { type: 'tick', now: s(70) })
  expect(view(state, s(70)).step.kind).toBe('exercise')
  state = reduce(state, { type: 'tick', now: s(90) })
  expect(view(state, s(90)).remaining).toBe(15)
})

test('skip marks the exercise skipped; back returns to the previous exercise', () => {
  let state = start([timed(30), timed(20), timed(10)], 0)
  state = reduce(state, { type: 'tick', now: s(10) })
  state = reduce(state, { type: 'skip', now: s(10) })
  expect(view(state, s(10)).step.kind).toBe('rest')
  state = reduce(state, { type: 'skip', now: s(11) })
  expect(view(state, s(11)).step).toMatchObject({ kind: 'exercise', item: 1 })
  state = reduce(state, { type: 'back', now: s(12) })
  expect(view(state, s(12))).toMatchObject({ step: { kind: 'exercise', item: 0 }, remaining: 30 })
  state = reduce(state, { type: 'skip', now: s(13) })
  state = reduce(state, { type: 'back', now: s(14) })
  expect(view(state, s(14)).step).toMatchObject({ kind: 'exercise', item: 0 })
  // Going back undoes the skip: done this time, it counts.
  state = reduce(state, { type: 'tick', now: s(44) })
  expect(summary(state).exercises[0]).toMatchObject({ skipped: false, secondsDone: 30 })
})

test('done on the last exercise finishes the workout', () => {
  let state = start([counted(10)], 0)
  state = reduce(state, { type: 'tick', now: s(5) })
  state = reduce(state, { type: 'done', now: s(45) })
  expect(view(state, s(45)).finished).toBe(true)
  expect(reduce(state, { type: 'tick', now: s(99) })).toBe(state)
})

test('beeps at 3, 2, 1 and on start, once each', () => {
  let state = start([timed(10)], 0)
  const heard: string[] = []
  let before = view(state, 0)
  for (let now = 0; now <= s(16); now += 250) {
    state = reduce(state, { type: 'tick', now })
    const after = view(state, now)
    heard.push(...beepsDue(before, after))
    before = after
  }
  // Get ready counts down into the exercise, which starts with a go and counts down to its end.
  expect(heard).toEqual(['count', 'count', 'count', 'go', 'count', 'count', 'count'])
})

test('summary counts active time and calories; skipped exercises count nothing', () => {
  let state = start([timed(60, 30, 8), timed(60, 30, 8), counted(10)], 0)
  state = reduce(state, { type: 'tick', now: s(95) }) // first exercise and its rest done
  state = reduce(state, { type: 'skip', now: s(100) })
  state = reduce(state, { type: 'skip', now: s(101) })
  state = reduce(state, { type: 'done', now: s(131) })
  const result = summary(state, 70)
  expect(result.durationSeconds).toBe(131)
  expect(result.activeSeconds).toBe(90)
  expect(result.kcal).toBeCloseTo(8 * 70 * (60 / 3600) + 4 * 70 * (30 / 3600), 1)
  expect(result.exercises.map((e) => [e.position, e.skipped, e.secondsDone, e.repsDone])).toEqual([
    [0, false, 60, null],
    [1, true, null, null],
    [2, false, null, 10],
  ])
})

test('a workout left early counts the unfinished exercises as skipped, and paused time is not counted', () => {
  let state = start([timed(30), timed(30)], 0)
  state = reduce(state, { type: 'tick', now: s(20) })
  state = reduce(state, { type: 'pause', now: s(20) })
  state = reduce(state, { type: 'resume', now: s(80) })
  const result = summary(state, 70, s(90))
  expect(result.durationSeconds).toBe(30)
  expect(result.exercises.map((e) => e.skipped)).toEqual([true, true])
})

describe('calories and the calendar day', () => {
  test('kcal: MET 8, 70 kg, 30 min is 280; unknown MET counts as 4', () => {
    expect(estimateKcal(8, 70, 1800)).toBe(280)
    expect(estimateKcal(null, 70, 1800)).toBe(140)
  })

  test('local date follows the phone, not UTC', () => {
    const lateEvening = new Date('2026-12-20T19:30:00Z') // 00:30 on the 21st in Tashkent
    expect(localDate(lateEvening, 'Asia/Tashkent')).toBe('2026-12-21')
    expect(localDate(lateEvening, 'America/New_York')).toBe('2026-12-20')
  })
})

test('a timed exercise paused partway still counts in full when it runs out, also as the last one', () => {
  let state = start([timed(30)], 0)
  state = reduce(state, { type: 'tick', now: s(15) })
  state = reduce(state, { type: 'pause', now: s(15) })
  state = reduce(state, { type: 'resume', now: s(100) })
  state = reduce(state, { type: 'tick', now: s(200) })
  expect(view(state, s(200)).finished).toBe(true)
  expect(summary(state).exercises[0]).toMatchObject({ skipped: false, secondsDone: 30 })
  expect(summary(state).durationSeconds).toBe(35)
})

test('clock text: minutes and seconds, hours when needed', async () => {
  const { formatClock } = await import('@/components/player/format')
  expect([formatClock(0), formatClock(9.4), formatClock(75), formatClock(3725)]).toEqual(['0:00', '0:09', '1:15', '1:02:05'])
})

test('a first meeting pauses at the exercise and opens its learn card; a known exercise does not', () => {
  const items = [timed(10, 5), counted(5)]
  const none = new Set<string>()
  let model = update(empty, { type: 'start', now: 0, items, seen: none, logId: 'log' })
  expect(model.learning).toBeNull()
  model = update(model, { type: 'tick', now: s(5), seen: none })
  expect(model.learning).toBe(0)
  expect(view(model.player!, s(60)).remaining).toBe(10)
  model = update(model, { type: 'learned', now: s(60) })
  expect(model.learning).toBeNull()
  expect(view(model.player!, s(65)).remaining).toBe(5)

  const known = new Set(['r5'])
  model = update(model, { type: 'tick', now: s(80), seen: known })
  expect(view(model.player!, s(80)).step).toMatchObject({ kind: 'exercise', item: 1 })
  expect(model.learning).toBeNull()
})

test('leaving the page pauses an unfinished workout and forgets one that is over', () => {
  const plank = { exerciseId: 'plank', reps: null, seconds: 30, restSeconds: 0, met: 4, tempo: { down: 1, hold: 1, up: 1 } }
  const seen = new Set(['plank'])
  const begun = update(empty, { type: 'start', now: 0, items: [plank], seen, logId: 'log' })

  const away = update(begun, { type: 'away', now: 15_000, left: false })
  expect(view(away.player!, 600_000)).toMatchObject({ paused: true, remaining: 20 })
  expect(away.logId).toBe('log')

  expect(update(begun, { type: 'away', now: 15_000, left: true })).toEqual(empty)
  const finished = update(begun, { type: 'tick', now: 60_000, seen })
  expect(finished.player!.finishedAt).toBe(35_000)
  expect(update(finished, { type: 'away', now: 61_000, left: false })).toEqual(empty)
  expect(update(empty, { type: 'away', now: 1, left: false })).toEqual(empty)
})
