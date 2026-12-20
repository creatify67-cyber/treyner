import { describe, expect, test } from 'vitest'
import { artUrl } from '@/lib/exercises/art'
import { parseExercise, parseTranslation } from '@/lib/exercises/parse'
import { saveProblem } from '@/lib/exercises/save-problem'
import { searchKey } from '@/lib/exercises/search'

describe('searchKey', () => {
  test.each(["qo'l", 'qo‘l', 'qo’l', 'qo`l', 'QOʻL'])('%s finds qoʻl', (typed) =>
    expect(searchKey(typed)).toBe(searchKey('qoʻl')))
  test('treats ё as е', () => expect(searchKey('Подъём')).toBe(searchKey('подъем')))
  test('drops characters with a meaning in database patterns', () =>
    expect(searchKey('50%_a,b\\')).toBe('50 a b'))
})

describe('saveProblem', () => {
  test.each([
    [{ code: '23514', message: 'exercise_incomplete' }, 'incomplete'],
    [{ code: '23514', message: 'violates check constraint "reviewed_text_is_complete"' }, 'incomplete'],
    [{ code: '23514', message: 'violates check constraint "exercises_met_check"' }, 'invalid'],
    [{ code: '23505', message: 'duplicate key' }, 'conflict'],
    [{ code: '23514', message: 'workout_incomplete' }, 'incomplete'],
    [{ code: '23505', message: 'duplicate key value violates unique constraint "workouts_slug_key"' }, 'taken'],
    [{ code: '42501', message: 'row-level security' }, 'forbidden'],
    [{ code: 'XX000', message: 'boom' }, 'invalid'],
  ])('%j is %s', (error, reason) => expect(saveProblem(error)).toBe(reason))
})

describe('artUrl', () => {
  test('RepDB pictures come from our bucket', () =>
    expect(artUrl('https://x.supabase.co', 'repdb', 'repdb/push-up-start.webp')).toBe(
      'https://x.supabase.co/storage/v1/object/public/exercise-art/repdb/push-up-start.webp',
    ))
  test('draft photos come from a fixed version of free-exercise-db', () =>
    expect(artUrl('https://x.supabase.co', 'free-exercise-db', '3_4_Sit-Up/0.jpg')).toMatch(
      /^https:\/\/raw\.githubusercontent\.com\/yuhonas\/free-exercise-db\/[0-9a-f]{40}\/exercises\/3_4_Sit-Up\/0\.jpg$/,
    ))
})

const exercise = {
  id: '3f1c1a52-7a1b-4c7e-9d55-0f3f6a1b2c3d',
  level: 'beginner',
  category: 'strength',
  equipment: ['dumbbell'],
  primaryMuscles: ['chest'],
  secondaryMuscles: ['triceps'],
  met: 5,
  artFrames: ['a.webp', 'b.webp'],
  tempo: { down: 2, hold: 1, up: 1 },
  forLaunch: true,
}

describe('parseExercise', () => {
  test('keeps a good one', () => expect(parseExercise(exercise)).toEqual(exercise))
  test('allows an unknown MET', () => expect(parseExercise({ ...exercise, met: null })).not.toBeNull())
  test.each([
    { id: 'x' },
    { level: 'expert' },
    { primaryMuscles: ['tail'] },
    { secondaryMuscles: ['chest'] },
    { met: 0 },
    { met: 99 },
    { tempo: { down: 0, hold: 1, up: 1 } },
    { tempo: { down: 2, hold: -1, up: 1 } },
    { equipment: 'dumbbell' },
    { category: '' },
  ])('refuses %j', (change) => expect(parseExercise({ ...exercise, ...change })).toBeNull())
  test('drops fields it does not know', () =>
    expect(parseExercise({ ...exercise, status: 'published' })).toEqual(exercise))
})

const translation = {
  exerciseId: exercise.id,
  language: 'uz',
  name: ' Planka ',
  instructions: ['Yoting. ', ''],
  cues: ['a', ' b ', 'c'],
  commonMistake: '',
  breathingCue: ' Nafas ',
  phaseLabels: ['x', '', 'z'],
  reviewed: false,
}

describe('parseTranslation', () => {
  test('tidies spaces and empty lines', () =>
    expect(parseTranslation(translation)).toEqual({
      ...translation,
      name: 'Planka',
      instructions: ['Yoting.'],
      cues: ['a', 'b', 'c'],
      commonMistake: null,
      breathingCue: 'Nafas',
      phaseLabels: ['x', '', 'z'],
    }))
  test.each([{ language: 'de' }, { name: '  ' }, { cues: ['a', 1] }, { reviewed: 'yes' }, { name: 'x'.repeat(201) }])(
    'refuses %j',
    (change) => expect(parseTranslation({ ...translation, ...change })).toBeNull(),
  )
  test('blank movement labels are dropped when none is filled', () =>
    expect(parseTranslation({ ...translation, phaseLabels: ['', ' ', ''] })?.phaseLabels).toEqual([]))
})
