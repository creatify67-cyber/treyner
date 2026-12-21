import { describe, expect, test } from 'vitest'
import { parseAnswers, parseUserPlans } from '@/lib/plans/parse'
import { currentPlan, planStatus, restDays, week } from '@/lib/plans/schedule'
import { starterPlan, trainingDays, type StarterWorkout } from '@/lib/plans/starter'
import type { Answers, UserPlan } from '@/lib/plans/types'
import { addDays } from '@/lib/progress/days'
import { streaks } from '@/lib/progress/stats'

const TODAY = '2026-12-21' // a Monday

const workout = (id: string, over: Partial<StarterWorkout> = {}): StarterWorkout => ({
  id,
  slug: id,
  level: 'beginner',
  goal: 'stay-fit',
  body_area: 'full-body',
  equipment: [],
  ...over,
})
const answers = (over: Partial<Answers> = {}): Answers => ({
  goal: 'stay-fit',
  level: 'beginner',
  daysPerWeek: 3,
  focusAreas: [],
  equipment: [],
  ...over,
})

describe('days of the week', () => {
  test.each([1, 2, 3, 4, 5, 6, 7])('%i a week: that many, the first at once', (count) => {
    const days = trainingDays(count)
    expect(days).toHaveLength(count)
    expect(days[0]).toBe(0)
    expect(new Set(days).size).toBe(count)
    expect(Math.max(...days)).toBeLessThan(7)
  })
  test('three a week leaves a day between them', () => {
    expect(trainingDays(3)).toEqual([0, 2, 4])
  })
})

describe('the starter plan', () => {
  const library = [
    workout('full', { body_area: 'full-body' }),
    workout('upper', { body_area: 'upper', goal: 'build-muscle' }),
    workout('lower', { body_area: 'lower', goal: 'build-muscle' }),
    workout('core', { body_area: 'core' }),
    workout('heavy', { equipment: ['dumbbell'], goal: 'build-muscle' }),
    workout('hard', { level: 'advanced' }),
  ]
  const used = (plan: (string | null)[]) => plan.filter((id) => id !== null)

  test('four weeks with a workout on the first day and as many as asked for', () => {
    const plan = starterPlan(answers(), library)
    expect(plan).toHaveLength(28)
    expect(plan[0]).not.toBeNull()
    expect(used(plan)).toHaveLength(12)
    expect(plan.map((id) => id !== null).slice(0, 7)).toEqual([true, false, true, false, true, false, false])
  })
  test('the same answers give the same plan, whatever order the library is in', () => {
    expect(starterPlan(answers(), [...library].reverse())).toEqual(starterPlan(answers(), library))
  })
  test('nothing the person has no equipment for, and nothing above their level', () => {
    expect(used(starterPlan(answers({ goal: 'build-muscle' }), library))).not.toContain('heavy')
    expect(used(starterPlan(answers({ daysPerWeek: 7 }), library))).not.toContain('hard')
    expect(used(starterPlan(answers({ goal: 'build-muscle', equipment: ['dumbbell'] }), library))).toContain('heavy')
    expect(used(starterPlan(answers({ level: 'advanced', daysPerWeek: 7 }), library))).toContain('hard')
  })
  test('starts with what fits goal and focus best, and brings in others as days repeat', () => {
    // upper: goal 3 + focus 2 + level 1 = 6. lower: 3 + 0 + 1. full: 0 + 1 + 1.
    const plan = used(starterPlan(answers({ goal: 'build-muscle', focusAreas: ['upper'] }), library))
    // Day 1 upper (6). Day 3: upper would repeat, so lower (4). Day 5: upper 6 - 2 = 4, before lower 4 - 2.
    expect(plan.slice(0, 3)).toEqual(['upper', 'lower', 'upper'])
    expect(new Set(plan).size).toBeGreaterThanOrEqual(4)
  })
  test('never the same workout twice in a row when there is another', () => {
    const plan = used(starterPlan(answers({ daysPerWeek: 7 }), library))
    plan.forEach((id, index) => expect(id).not.toBe(plan[index + 1]))
  })
  test('one workout fills every training day', () => {
    expect(new Set(used(starterPlan(answers(), [workout('only')])))).toEqual(new Set(['only']))
  })
  test('a beginner in a library of harder workouts gets the easiest that fit', () => {
    const plan = starterPlan(answers(), [workout('mid', { level: 'intermediate' }), workout('hard', { level: 'advanced' })])
    expect(new Set(used(plan))).toEqual(new Set(['mid']))
  })
  test('nothing that fits: no plan rather than an empty one', () => {
    expect(starterPlan(answers(), [])).toEqual([])
    expect(starterPlan(answers(), [workout('heavy', { equipment: ['barbell'] })])).toEqual([])
  })
})

const plan = (over: Partial<UserPlan> = {}): UserPlan => ({
  id: crypto.randomUUID(),
  kind: 'plan',
  planId: null,
  titles: {},
  startDate: TODAY,
  days: ['a', null, 'b'],
  endedOn: null,
  editedAt: '2026-12-21T06:00:00.000Z',
  ...over,
})
const log = (localDate: string, workoutId: string | null = 'x') => ({ localDate, workoutId })

describe('which plan is current', () => {
  test('the newest one of its kind that was not stopped', () => {
    const old = plan({ editedAt: '2026-12-01T00:00:00.000Z', days: Array(40).fill('a'), startDate: '2026-12-01' })
    const fresh = plan()
    const challenge = plan({ kind: 'challenge' })
    const stopped = plan({ editedAt: '2026-12-21T09:00:00.000Z', endedOn: TODAY })
    const all = [old, fresh, challenge, stopped]
    expect(currentPlan(all, 'plan', TODAY)).toBe(fresh)
    expect(currentPlan(all, 'challenge', TODAY)).toBe(challenge)
    expect(currentPlan([stopped], 'plan', TODAY)).toBeNull()
  })
  test('a finished one stays for a week, to say so', () => {
    const three = plan() // days 21, 22, 23
    expect(currentPlan([three], 'plan', '2026-12-29')).toBe(three)
    expect(currentPlan([three], 'plan', '2026-12-30')).toBeNull()
  })
})

describe('where a person is in a plan', () => {
  test('day by day: done, missed, rest, today, still to come', () => {
    const five = plan({ startDate: '2026-12-18', days: ['a', 'b', null, 'a', 'b'] })
    const status = planStatus(five, [log('2026-12-18', 'a'), log('2026-12-19', 'other')], TODAY)
    expect(status).toEqual({
      day: 4,
      length: 5,
      over: false,
      states: ['done', 'missed', 'rest', 'today', 'upcoming'],
      workoutId: 'a',
      doneToday: false,
      doneCount: 1,
      next: { date: '2026-12-22', workoutId: 'b' },
    })
  })
  test('finishing the workout of the day finishes the day; another workout does not', () => {
    expect(planStatus(plan(), [log(TODAY, 'b')], TODAY)).toMatchObject({ doneToday: false, states: ['today', 'rest', 'upcoming'] })
    expect(planStatus(plan(), [log(TODAY, 'a')], TODAY)).toMatchObject({ doneToday: true, doneCount: 1, states: ['done', 'rest', 'upcoming'] })
  })
  test('a rest day has no workout and says what is next', () => {
    expect(planStatus(plan(), [], '2026-12-22')).toMatchObject({ day: 2, workoutId: null, next: { date: '2026-12-23', workoutId: 'b' } })
  })
  test('on the last day it is not over; the day after it is', () => {
    expect(planStatus(plan(), [], '2026-12-23')).toMatchObject({ day: 3, over: false, next: null })
    expect(planStatus(plan(), [], '2026-12-24')).toMatchObject({ day: 3, over: true, workoutId: null, next: null, states: ['missed', 'rest', 'missed'] })
  })
  test('begun, then flown west: the first day, not day zero', () => {
    expect(planStatus(plan(), [], '2026-12-20')).toMatchObject({ day: 1, workoutId: 'a', states: ['today', 'rest', 'upcoming'] })
  })
})

describe('rest days', () => {
  const rests = (plans: UserPlan[]) => [...restDays(plans)].sort()
  test('come from the plan, until it was stopped or a newer one began', () => {
    const long = plan({ days: ['a', null, 'a', null, 'a', null] })
    expect(rests([long])).toEqual(['2026-12-22', '2026-12-24', '2026-12-26'])
    expect(rests([{ ...long, endedOn: '2026-12-24' }])).toEqual(['2026-12-22', '2026-12-24'])
    const next = plan({ startDate: '2026-12-24', days: ['b', null], editedAt: '2026-12-24T06:00:00.000Z' })
    expect(rests([long, next])).toEqual(['2026-12-22', '2026-12-25'])
  })
  test('with two plans, only a day on which both rest', () => {
    const challenge = plan({ kind: 'challenge', days: ['c', 'c', null, null] })
    // The plan rests on the 22nd, the challenge on the 23rd and 24th; the plan ends on the 23rd with a workout.
    expect(rests([plan(), challenge])).toEqual(['2026-12-24'])
  })
})

describe('a streak with rest days', () => {
  const rest = new Set(['2026-12-19', '2026-12-20'])
  test('goes on over them without counting them', () => {
    expect(streaks(['2026-12-17', '2026-12-18', TODAY], TODAY, rest)).toEqual({ current: 3, longest: 3 })
    expect(streaks(['2026-12-17', '2026-12-18'], TODAY, rest)).toEqual({ current: 2, longest: 2 })
  })
  test('is over once a training day was missed', () => {
    expect(streaks(['2026-12-17', '2026-12-18'], '2026-12-22', rest)).toEqual({ current: 0, longest: 2 })
    expect(streaks(['2026-12-16'], TODAY, rest)).toEqual({ current: 0, longest: 1 })
  })
  test('rest without any workout is no streak', () => {
    expect(streaks([], TODAY, new Set([TODAY, '2026-12-20']))).toEqual({ current: 0, longest: 0 })
  })
})

test('the week on Home, Monday to Sunday', () => {
  const thursday = '2026-12-24'
  const four = plan({ startDate: '2026-12-22', days: ['a', null, 'a', 'b', null] })
  expect(week([four], [log('2026-12-21')], thursday)).toEqual([
    { date: '2026-12-21', state: 'done' },
    { date: '2026-12-22', state: 'missed' },
    { date: '2026-12-23', state: 'rest' },
    { date: '2026-12-24', state: 'planned' },
    { date: '2026-12-25', state: 'planned' },
    { date: '2026-12-26', state: 'rest' },
    { date: '2026-12-27', state: 'none' },
  ])
  expect(week([], [], thursday).every((day) => day.state === 'none')).toBe(true)
  expect(week([], [], '2026-12-27')[6].date).toBe('2026-12-27')
  expect(addDays(week([], [], thursday)[0].date, 6)).toBe('2026-12-27')
})

describe('what the server takes', () => {
  const id = '6f1c2b7e-8a3d-4c55-9f10-2b7e8a3d4c55'
  const good = plan({ id, planId: id, titles: { uz: 'Reja' }, days: [id, null] })
  test('complete plans, without anything extra', () => {
    expect(parseUserPlans([{ ...good, owner: 'user-a', synced: false }])).toEqual([good])
    expect(parseUserPlans([{ ...good, planId: null, endedOn: TODAY }])).toEqual([{ ...good, planId: null, endedOn: TODAY }])
  })
  test('odd ones are left out, so one cannot hold back the others', () => {
    for (const over of [
      { id: 'x' }, { kind: 'diet' }, { planId: 'x' }, { titles: [] }, { titles: { uz: 5 } }, { titles: { de: 'x' } }, { titles: { uz: 'x'.repeat(200) } },
      { startDate: 'today' }, { days: [] }, { days: ['x'] }, { days: Array(91).fill(null) }, { endedOn: '2026-02-30' }, { editedAt: 'now' },
    ]) {
      expect(parseUserPlans([{ ...good, ...over }, good]), JSON.stringify(over)).toEqual([good])
    }
    expect(parseUserPlans('x')).toBeNull()
    expect(parseUserPlans(Array(51).fill(good))).toBeNull()
  })
  const saved = { ...answers({ focusAreas: ['core'], equipment: ['dumbbell'] }), language: 'uz', editedAt: '2026-12-21T06:00:00.000Z' }
  test('answers, checked the same way', () => {
    expect(parseAnswers({ ...saved, owner: 'x' })).toEqual(saved)
    for (const over of [
      { goal: 'fly' }, { level: 'god' }, { daysPerWeek: 0 }, { daysPerWeek: 2.5 }, { focusAreas: ['ears'] }, { focusAreas: 'core' },
      { equipment: ['DROP TABLE'] }, { equipment: Array(30).fill('dumbbell') }, { language: 'de' }, { editedAt: null },
    ]) {
      expect(parseAnswers({ ...saved, ...over }), JSON.stringify(over)).toBeNull()
    }
  })
})
