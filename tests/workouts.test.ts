import { expect, test } from 'vitest'
import { workoutDuration } from '@/lib/workouts/duration'
import { parseNewWorkout, parseWorkoutItems, parseWorkoutText } from '@/lib/workouts/parse'

const id = '0b9e6a52-6f1e-4c55-9a51-1f0a4b8c2d11'
const item = (over: Record<string, unknown> = {}) => ({ exerciseId: id, reps: null, seconds: 30, restSeconds: 15, ...over })

test('items: exactly one of reps or seconds, within limits', () => {
  expect(parseWorkoutItems([item(), item({ reps: 12, seconds: null })])).toEqual([
    { exerciseId: id, reps: null, seconds: 30, restSeconds: 15 },
    { exerciseId: id, reps: 12, seconds: null, restSeconds: 15 },
  ])
  for (const bad of [
    { reps: 10, seconds: 30 },
    { reps: null, seconds: null },
    { seconds: 4 },
    { seconds: 601 },
    { reps: 0, seconds: null },
    { reps: 101, seconds: null },
    { reps: 2.5, seconds: null },
    { restSeconds: 301 },
    { restSeconds: -1 },
    { exerciseId: 'not-an-id' },
  ]) {
    expect(parseWorkoutItems([item(bad)]), JSON.stringify(bad)).toBeNull()
  }
})

test('items: at most 40, and an empty list is allowed while building', () => {
  expect(parseWorkoutItems([])).toEqual([])
  expect(parseWorkoutItems(Array.from({ length: 40 }, () => item()))).toHaveLength(40)
  expect(parseWorkoutItems(Array.from({ length: 41 }, () => item()))).toBeNull()
  expect(parseWorkoutItems('nope')).toBeNull()
})

test('new workout: address, level, goal and body area are checked', () => {
  const good = { slug: 'morning-full-body', level: 'beginner', goal: 'stay-fit', bodyArea: 'full-body' }
  expect(parseNewWorkout(good)).toEqual(good)
  expect(parseNewWorkout({ ...good, slug: ' Morning Body ' })).toEqual({ ...good, slug: 'morning-body' })
  for (const bad of [{ slug: '' }, { slug: '--' }, { level: 'pro' }, { goal: 'fun' }, { bodyArea: 'legs' }]) {
    expect(parseNewWorkout({ ...good, ...bad }), JSON.stringify(bad)).toBeNull()
  }
})

test('text: a title is required; description is optional and trimmed', () => {
  const good = { workoutId: id, language: 'uz', title: ' Ertalabki mashq ', description: '  ', reviewed: true }
  expect(parseWorkoutText(good)).toEqual({ ...good, title: 'Ertalabki mashq', description: null })
  expect(parseWorkoutText({ ...good, title: '  ' })).toBeNull()
  expect(parseWorkoutText({ ...good, language: 'de' })).toBeNull()
  expect(parseWorkoutText({ ...good, title: 'x'.repeat(121) })).toBeNull()
})

test('duration: seconds, reps x tempo and rest, with no rest after the last exercise', () => {
  const tempo = { down: 2, hold: 1, up: 1 }
  expect(
    workoutDuration([
      { reps: null, seconds: 30, restSeconds: 15, tempo },
      { reps: null, seconds: 30, restSeconds: 15, tempo },
      { reps: 10, seconds: null, restSeconds: 15, tempo },
    ]),
  ).toBe(130)
  expect(workoutDuration([])).toBe(0)
})
