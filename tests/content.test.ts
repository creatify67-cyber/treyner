import { expect, test } from 'vitest'
import {
  durationBand,
  exerciseFilters,
  filterExercises,
  filterWorkouts,
  libraryFilters,
  pickText,
  workoutsForMuscle,
} from '@/lib/content/filters'
import type { PublicExercise, PublicWorkout } from '@/lib/content/types'
import { searchKey } from '@/lib/exercises/search'

const workout = (over: Partial<PublicWorkout>): PublicWorkout => ({
  id: crypto.randomUUID(),
  slug: 'w',
  level: 'beginner',
  goal: 'stay-fit',
  body_area: 'full-body',
  duration_seconds: 600,
  equipment: [],
  primary_muscles: [],
  cover: null,
  texts: { en: { title: 'Workout', description: null } },
  items: [],
  search: 'w workout',
  ...over,
})

const exercise = (over: Partial<PublicExercise>): PublicExercise => ({
  id: crypto.randomUUID(),
  slug: 'e',
  level: 'beginner',
  equipment: [],
  primary_muscles: [],
  secondary_muscles: [],
  met: null,
  art_source: 'repdb',
  art_frames: ['a.webp', 'b.webp'],
  tempo: { down: 1, hold: 1, up: 1 },
  texts: {},
  search: 'e',
  ...over,
})

test('length bands: up to 10 minutes is short, up to 20 medium, longer is long', () => {
  expect(durationBand(600)).toBe('short')
  expect(durationBand(601)).toBe('medium')
  expect(durationBand(1200)).toBe('medium')
  expect(durationBand(1201)).toBe('long')
})

test('library filters from the address keep known values and ignore the rest', () => {
  expect(
    libraryFilters({ area: 'upper', level: 'beginner', length: 'short', goal: 'mobility', equipment: 'dumbbell', q: '  push ' }),
  ).toEqual({ q: 'push', area: 'upper', level: 'beginner', length: 'short', goal: 'mobility', equipment: 'dumbbell' })
  expect(libraryFilters({ equipment: 'none' })).toEqual({ q: '', equipment: 'none' })
  expect(
    libraryFilters({ area: 'legs', level: 'pro', length: 'forever', goal: 'fame', equipment: 'spaceship', page: '2' }),
  ).toEqual({ q: '' })
  expect(libraryFilters({ q: 'x'.repeat(500) }).q).toHaveLength(100)
})

test('each workout filter narrows the list', () => {
  const list = [
    workout({ slug: 'a', body_area: 'upper', equipment: ['dumbbell'], duration_seconds: 300 }),
    workout({ slug: 'b', body_area: 'lower', level: 'advanced', duration_seconds: 1500 }),
    workout({ slug: 'c', goal: 'mobility', duration_seconds: 900 }),
  ]
  const slugs = (filters: Parameters<typeof filterWorkouts>[1]) => filterWorkouts(list, filters).map((w) => w.slug)
  expect(slugs({ q: '' })).toEqual(['a', 'b', 'c'])
  expect(slugs({ q: '', area: 'upper' })).toEqual(['a'])
  expect(slugs({ q: '', level: 'advanced' })).toEqual(['b'])
  expect(slugs({ q: '', length: 'medium' })).toEqual(['c'])
  expect(slugs({ q: '', goal: 'mobility' })).toEqual(['c'])
  expect(slugs({ q: '', equipment: 'none' })).toEqual(['b', 'c'])
  expect(slugs({ q: '', equipment: 'dumbbell' })).toEqual(['a'])
})

test('search ignores case and the kind of apostrophe', () => {
  const list = [workout({ slug: 'arms', search: searchKey('Qoʻl mashqlari arms') }), workout({ slug: 'legs', search: searchKey('Oyoq legs') })]
  for (const q of ["qo'l", 'QOʻL', 'qo’l', 'qol']) {
    expect(filterWorkouts(list, { q }).map((w) => w.slug), q).toEqual(['arms'])
  }
})

test('exercise filters: a muscle matches main or helper muscles; unknown muscles are ignored', () => {
  const list = [
    exercise({ slug: 'press', primary_muscles: ['chest'], secondary_muscles: ['triceps'] }),
    exercise({ slug: 'dip', primary_muscles: ['triceps'] }),
    exercise({ slug: 'squat', primary_muscles: ['quads'], equipment: ['barbell'] }),
  ]
  expect(exerciseFilters({ muscle: 'triceps', q: 'x' })).toEqual({ q: 'x', muscle: 'triceps' })
  expect(exerciseFilters({ muscle: 'wings' })).toEqual({ q: '' })
  expect(filterExercises(list, { q: '', muscle: 'triceps' }).map((e) => e.slug)).toEqual(['press', 'dip'])
  expect(filterExercises(list, { q: '', equipment: 'none' }).map((e) => e.slug)).toEqual(['press', 'dip'])
})

test('workouts for a muscle are those that train it as a main muscle', () => {
  const list = [workout({ slug: 'a', primary_muscles: ['chest'] }), workout({ slug: 'b', primary_muscles: ['quads'] })]
  expect(workoutsForMuscle(list, 'chest').map((w) => w.slug)).toEqual(['a'])
})

test('text falls back to English, then to any language', () => {
  expect(pickText({ en: 'en', uz: 'uz' }, 'uz')).toBe('uz')
  expect(pickText({ en: 'en' }, 'ru')).toBe('en')
  expect(pickText({ uz: 'uz' }, 'ru')).toBe('uz')
  expect(pickText({}, 'ru')).toBeUndefined()
})
