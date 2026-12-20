import { readFileSync } from 'node:fs'
import { describe, expect, test } from 'vitest'
import { mergeSources } from '../src/lib/import/merge'
import { normalizeName } from '../src/lib/import/normalize'
import type { FreeDbExercise, ImportedExercise, RepDbExercise } from '../src/lib/import/types'
import { validateImport } from '../src/lib/import/validate'

// Invented examples: RepDB's own files must never be committed.
const rep = (over: Partial<RepDbExercise> = {}): RepDbExercise => ({
  id: 'push-up',
  name_en: 'Push-Up',
  category: 'strength',
  force_type: 'push',
  difficulty: 'beginner',
  primary_muscles: ['pectoralis_major', 'triceps_brachii'],
  secondary_muscles: ['anterior_deltoid'],
  instructions_en: ['Start.', 'Finish.'],
  tips_en: ['One', 'Two', 'Three'],
  images: { flat: ['start', 'peak'] },
  met: 5,
  ...over,
})

const free = (over: Partial<FreeDbExercise> = {}): FreeDbExercise => ({
  id: 'Pushups',
  name: 'Pushups',
  level: 'expert',
  category: 'strength',
  force: 'push',
  equipment: 'body only',
  primaryMuscles: ['chest'],
  secondaryMuscles: ['shoulders'],
  instructions: ['Other text.'],
  images: ['Pushups/0.jpg', 'Pushups/1.jpg'],
  ...over,
})

describe('normalizeName', () => {
  test.each([
    ['Push-Ups', 'push up'],
    ['Pushups', 'Push-Up'],
    ['Farmer’s Walk', 'farmers walk'],
  ])('%s is the same exercise as %s', (a, b) => expect(normalizeName(a)).toBe(normalizeName(b)))

  test('keeps words that only end in ss', () =>
    expect(normalizeName('Bench Press')).not.toBe(normalizeName('Bench Pre')))
})

describe('mergeSources', () => {
  test('joins the same exercise from both sources and prefers RepDB', () => {
    const merged = mergeSources([rep()], [free()], {})
    expect(merged).toHaveLength(1)
    expect(merged[0]).toEqual({
      slug: 'push-up',
      source: 'repdb',
      sourceId: 'push-up',
      category: 'strength',
      level: 'beginner',
      equipment: [],
      primaryMuscles: ['chest', 'triceps'],
      secondaryMuscles: ['front-delts'],
      met: 5,
      isHold: false,
      artSource: 'repdb',
      artFrames: ['repdb/push-up-start.webp', 'repdb/push-up-peak.webp'],
      status: 'draft',
      en: { name: 'Push-Up', instructions: ['Start.', 'Finish.'], cues: ['One', 'Two', 'Three'] },
    } satisfies ImportedExercise)
  })

  test('an alias joins exercises with different names', () => {
    const bridge = rep({ id: 'glute-bridge', name_en: 'Glute Bridge' })
    const lift = free({ id: 'Butt_Lift_Bridge', name: 'Butt Lift (Bridge)' })
    expect(mergeSources([bridge], [lift], {})).toHaveLength(2)
    expect(mergeSources([bridge], [lift], { 'glute-bridge': 'Butt_Lift_Bridge' })).toHaveLength(1)
  })

  test('fills muscles RepDB leaves out', () => {
    const [merged] = mergeSources([rep({ primary_muscles: undefined })], [free()], {})
    expect(merged.primaryMuscles).toEqual(['chest'])
  })

  test('an entry only in free-exercise-db becomes its own draft', () => {
    const [, only] = mergeSources([rep()], [free({ id: 'Ab_Roller', name: 'Ab Roller', equipment: 'other' })], {})
    expect(only).toMatchObject({
      slug: 'ab-roller',
      source: 'free-exercise-db',
      level: 'advanced',
      equipment: ['other'],
      met: null,
      artSource: 'free-exercise-db',
      status: 'draft',
      en: { cues: [] },
    })
  })

  test('lists every piece of equipment an exercise needs', () => {
    const [merged] = mergeSources(
      [rep({ equipment: 'resistance_band', additional_required_equipment: ['flat_bench'] })],
      [],
      {},
    )
    expect(merged.equipment).toEqual(['resistance-band', 'flat-bench'])
  })

  test('turns the frames round for exercises drawn the other way', () => {
    const [turned, normal] = mergeSources([rep(), rep({ id: 'dip', name_en: 'Dip' })], [], {}, ['push-up'])
    expect(turned.artFrames).toEqual(['repdb/push-up-peak.webp', 'repdb/push-up-start.webp'])
    expect(normal.artFrames).toEqual(['repdb/dip-start.webp', 'repdb/dip-peak.webp'])
  })

  test('a still hold has one frame', () => {
    const [plank] = mergeSources(
      [rep({ id: 'plank', name_en: 'Plank', force_type: 'static', images: { flat: ['main'] } })],
      [],
      {},
    )
    expect(plank).toMatchObject({ isHold: true, artFrames: ['repdb/plank-main.webp'] })
  })

  test('stops on a muscle it does not know', () => {
    expect(() => mergeSources([rep({ primary_muscles: ['tail'] })], [], {})).toThrow(/tail/)
  })
})

describe('validateImport', () => {
  const many = (extra: ImportedExercise[] = []) => {
    const [base] = mergeSources([rep()], [], {})
    return [
      ...Array.from({ length: 800 }, (_, i) => ({ ...base, slug: `e-${i}`, sourceId: `e-${i}` })),
      ...extra,
    ]
  }
  const [base] = mergeSources([rep()], [], {})

  test('accepts a good import', () => expect(validateImport(many(), ['e-0'])).toEqual([]))
  test('reports duplicate slugs', () =>
    expect(validateImport(many([{ ...base, slug: 'e-1' }]), [])).toEqual(['duplicate slug: e-1']))
  test('reports fewer than 800 exercises', () =>
    expect(validateImport([base], [])).toEqual(['only 1 exercises, expected at least 800']))
  test('reports a launch slug that is missing', () =>
    expect(validateImport(many(), ['nope'])).toEqual(['launch exercise missing: nope']))
  test('reports a repeated launch slug', () =>
    expect(validateImport(many(), ['e-0', 'e-0'])).toEqual(['launch exercise listed twice: e-0']))
  test('reports a launch move with one frame, but accepts a one-frame hold', () => {
    const still = { ...base, slug: 'still', artFrames: ['a.webp'] }
    const hold = { ...base, slug: 'hold', artFrames: ['a.webp'], isHold: true }
    expect(validateImport(many([still, hold]), ['still', 'hold'])).toEqual([
      'launch exercise needs two frames: still',
    ])
  })
  test('reports a launch exercise without RepDB art', () => {
    const other = { ...base, slug: 'other', artSource: 'free-exercise-db' as const }
    expect(validateImport(many([other]), ['other'])).toEqual(['launch exercise has no RepDB art: other'])
  })
})

test('the launch list holds 100 different exercises', () => {
  const launch: string[] = JSON.parse(readFileSync('data/launch-exercises.json', 'utf8'))
  expect(new Set(launch).size).toBe(100)
  expect(launch).toHaveLength(100)
})
