import { readFileSync } from 'node:fs'
import { describe, expect, test } from 'vitest'
import { planDays } from '@/lib/import/plan-days'
import { routing, type Locale } from '@/i18n/routing'
import { planTempo, planTexts, type LaunchText, type TextRow } from '@/lib/import/texts'
import { lessonBlocks } from '@/lib/lessons/body'
import { parseLesson } from '@/lib/lessons/parse'
import { MAX_LESSON } from '@/lib/lessons/types'
import { bodyAreas, goals, MAX_ITEMS } from '@/lib/workouts/types'
import { workoutDuration } from '@/lib/workouts/duration'

const read = (name: string) => JSON.parse(readFileSync(new URL(`../data/${name}.json`, import.meta.url), 'utf8'))
const launch: string[] = read('launch-exercises')
const texts = Object.fromEntries(routing.locales.map((locale) => [locale, read(`launch-texts/${locale}`)])) as Record<
  string,
  Record<string, LaunchText>
>
const tempo = read('launch-tempo') as Record<string, { down: number; hold: number; up: number }>
type StarterWorkout = {
  slug: string
  level: string
  goal: string
  bodyArea: string
  texts: Record<string, { title: string; description: string }>
  rounds: number
  items: { exercise: string; reps?: number; seconds?: number; rest: number }[]
}
const workouts: StarterWorkout[] = read('starter-workouts')
const everyString = (text: LaunchText) => [
  text.name,
  text.commonMistake,
  text.breathingCue,
  ...text.cues,
  ...text.instructions,
  ...text.phaseLabels,
]

describe.each([...routing.locales])('launch texts in %s', (locale) => {
  test('every launch exercise has complete text, and nothing else does', () => {
    expect(Object.keys(texts[locale]).sort()).toEqual([...launch].sort())
    for (const [slug, text] of Object.entries(texts[locale])) {
      expect(text.cues, slug).toHaveLength(3)
      expect(text.phaseLabels, slug).toHaveLength(3)
      expect(text.instructions.length, slug).toBeGreaterThanOrEqual(3)
      for (const value of everyString(text)) {
        expect(value.trim(), slug).toBe(value)
        expect(value, slug).not.toBe('')
      }
    }
  })

  test('cues fit two lines on a phone and captions stay short', () => {
    for (const [slug, text] of Object.entries(texts[locale])) {
      for (const cue of text.cues) expect(cue.length, `${slug}: ${cue}`).toBeLessThanOrEqual(80)
      for (const label of text.phaseLabels) expect(label.length, `${slug}: ${label}`).toBeLessThanOrEqual(24)
    }
  })

  test('no two exercises share a name', () => {
    const names = Object.values(texts[locale]).map((text) => text.name.toLowerCase())
    expect(names.filter((name, index) => names.indexOf(name) !== index)).toEqual([])
  })
})

test('Uzbek uses the right letters: oʻ and gʻ with U+02BB, never a plain apostrophe', () => {
  const words = [
    ...Object.values(texts.uz).flatMap(everyString),
    ...workouts.flatMap((workout) => [workout.texts.uz.title, workout.texts.uz.description]),
  ].join('\n')
  expect(words).toMatch(/oʻ/)
  expect(words.match(/.{0,12}['‘’`].{0,6}/g)).toBeNull()
  expect(words.match(/[oOgG]ʼ/g)).toBeNull()
})

describe('starter workouts', () => {
  const regular = { down: 2, hold: 1, up: 1 }

  test('there are six, each with its own slug and text in every language', () => {
    expect(new Set(workouts.map((workout) => workout.slug)).size).toBe(6)
    for (const workout of workouts) {
      expect(workout.slug).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/)
      expect(goals).toContain(workout.goal)
      expect(bodyAreas).toContain(workout.bodyArea)
      expect(['beginner', 'intermediate', 'advanced']).toContain(workout.level)
      for (const locale of routing.locales) {
        expect(workout.texts[locale].title.length).toBeGreaterThan(0)
        expect(workout.texts[locale].title.length).toBeLessThanOrEqual(120)
        expect(workout.texts[locale].description.length).toBeGreaterThan(0)
      }
    }
  })

  test.each(workouts.map((workout) => [workout.slug, workout] as const))(
    '%s uses launch exercises and lasts 8 to 30 minutes',
    (_slug, workout) => {
      const items = Array.from({ length: workout.rounds }, () => workout.items).flat()
      expect(items.length).toBeLessThanOrEqual(MAX_ITEMS)
      for (const item of items) {
        expect(launch).toContain(item.exercise)
        expect([item.reps, item.seconds].filter((value) => value !== undefined)).toHaveLength(1)
      }
      const seconds = workoutDuration(
        items.map(({ exercise, reps, seconds, rest }) => ({
          reps: reps ?? null,
          seconds: seconds ?? null,
          restSeconds: rest,
          tempo: tempo[exercise] ?? regular,
        })),
      )
      expect(seconds).toBeGreaterThanOrEqual(8 * 60)
      expect(seconds).toBeLessThanOrEqual(30 * 60)
    },
  )
})

describe('importing the texts', () => {
  const text: LaunchText = {
    name: 'Our name',
    cues: ['a', 'b', 'c'],
    commonMistake: 'm',
    breathingCue: 'b',
    phaseLabels: ['d', 'h', 'u'],
    instructions: ['1', '2', '3'],
  }
  const row = (over: Partial<TextRow> = {}): TextRow => ({
    exerciseId: 'x',
    language: 'en',
    name: 'Source name',
    instructions: ['source step'],
    cues: ['source tip'],
    commonMistake: null,
    breathingCue: null,
    phaseLabels: [],
    reviewStatus: 'draft',
    reviewedAt: null,
    updatedAt: 't1',
    ...over,
  })
  const plan = (rows: TextRow[]) =>
    planTexts({
      exercises: [{ id: 'x', slug: 'push-up' }],
      rows,
      imported: { 'push-up': { name: 'Source name', instructions: ['source step'], cues: ['source tip'] } },
      texts: { uz: { 'push-up': text }, en: { 'push-up': text } },
    })

  test('adds missing languages and replaces text that is still exactly as first imported', () => {
    const { add, replace, kept } = plan([row()])
    expect(add.map((item) => item.language)).toEqual(['uz'])
    expect(replace).toEqual([{ exerciseId: 'x', language: 'en', updatedAt: 't1', text }])
    expect(kept).toBe(0)
  })

  test.each([
    ['edited name', { name: 'Better name' }],
    ['edited cues', { cues: ['source tip', 'mine'] }],
    ['edited steps', { instructions: [] }],
    ['added mistake', { commonMistake: 'mine' }],
    ['added breathing', { breathingCue: 'mine' }],
    ['added captions', { phaseLabels: ['x', 'y', 'z'] }],
    ['reviewed', { reviewStatus: 'reviewed' as const, reviewedAt: 't0' }],
  ])('keeps text a person has touched: %s', (_name, over) => {
    const { replace, kept } = plan([row(over)])
    expect(replace).toEqual([])
    expect(kept).toBe(1)
  })

  test('a second run changes nothing', () => {
    const ours = (language: string) => row({ language, ...text, updatedAt: 't2' })
    expect(plan([ours('uz'), ours('en')])).toEqual({ add: [], replace: [], kept: 2 })
  })

  test('sets the speed of quick and slow moves only while it is still the default one', () => {
    const fast = { down: 0.5, hold: 0, up: 0.5 }
    const exercise = (over: object) => ({ id: 'x', slug: 'jumping-jacks', status: 'draft', updatedAt: 't1', tempo: { down: 2, hold: 1, up: 1 }, ...over })
    const wanted = { 'jumping-jacks': fast }
    expect(planTempo([exercise({})], wanted)).toEqual([{ id: 'x', updatedAt: 't1', tempo: fast }])
    expect(planTempo([exercise({ tempo: { down: 2, hold: 2, up: 1 } })], wanted)).toEqual([])
    expect(planTempo([exercise({ status: 'published' })], wanted)).toEqual([])
    expect(planTempo([exercise({ tempo: fast })], wanted)).toEqual([])
    expect(planTempo([exercise({ slug: 'plank' })], wanted)).toEqual([])
  })
})

type StarterPlan = {
  slug: string
  kind: string
  level: string
  featured: boolean
  week: (string | null)[]
  end: (string | null)[]
  texts: Record<Locale, { title: string; description: string }>
}

describe('starter challenges', () => {
  const plans: StarterPlan[] = read('starter-plans')
  test.each(plans.map((plan) => [plan.slug, plan] as const))('%s: 30 days a beginner can do without equipment', (_slug, plan) => {
    const days = planDays(plan)
    expect(days).toHaveLength(30)
    expect([days[0], days[29]]).not.toContain(null)
    const easy = workouts.filter((workout) => workout.level === 'beginner').map((workout) => workout.slug)
    for (const day of days) if (day !== null) expect(easy).toContain(day)
    // At least one rest day in every seven.
    for (let start = 0; start + 7 <= 30; start += 1) expect(days.slice(start, start + 7)).toContain(null)
  })
  test('complete text in three languages, with Uzbek letters', () => {
    for (const plan of plans) {
      expect(Object.keys(plan.texts).sort()).toEqual([...routing.locales].sort())
      for (const { title, description } of Object.values(plan.texts)) {
        expect(title.trim()).not.toBe('')
        expect(title.length).toBeLessThanOrEqual(120)
        expect(description.length).toBeGreaterThan(20)
      }
      expect(JSON.stringify(plan.texts.uz)).not.toMatch(/[og]['‘’`]/i)
    }
  })
  test('one of them is featured', () => {
    expect(plans.filter((plan) => plan.featured)).toHaveLength(1)
  })
})

type StarterLesson = {
  slug: string
  position: number
  exercise: string | null
  mainMuscles: string[]
  helperMuscles: string[]
  texts: Record<Locale, { title: string; body: string }>
}

describe('starter lessons', () => {
  const lessons: StarterLesson[] = read('starter-lessons')
  test('are the two the plan names', () => {
    expect(lessons.map((lesson) => lesson.slug)).toEqual(['how-a-squat-works', 'why-warm-up'])
  })
  test.each(lessons.map((lesson) => [lesson.slug, lesson] as const))('%s: complete in three languages', (_slug, lesson) => {
    if (lesson.exercise) expect(launch).toContain(lesson.exercise)
    expect(parseLesson({ ...lesson, id: crypto.randomUUID(), exerciseId: null })).toMatchObject({
      slug: lesson.slug,
      main_muscles: lesson.mainMuscles,
      helper_muscles: lesson.helperMuscles,
    })
    const shapes = routing.locales.map((language) => {
      const { title, body } = lesson.texts[language]
      expect(title.length).toBeLessThanOrEqual(120)
      expect(body.length).toBeLessThanOrEqual(MAX_LESSON)
      return lessonBlocks(body).map((block) => (block.kind === 'list' ? block.items.length : 'text'))
    })
    // The same paragraphs and lists, so nothing was left out in one language.
    expect(shapes[1]).toEqual(shapes[0])
    expect(shapes[2]).toEqual(shapes[0])
    expect(Object.values(lesson.texts.uz).join(' ')).not.toMatch(/[og]['‘’`]/i)
    expect(Object.values(lesson.texts.ru).join(' ')).toMatch(/[а-я]/)
  })
})
