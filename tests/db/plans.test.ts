import { afterAll, beforeAll, describe, expect, test } from 'vitest'
import { draftWorkout, publishedExercise } from './content-helpers'
import { createTestDb, one, type TestDb } from './setup'

let t: TestDb
let user: string, other: string, editor: string, admin: string, exercise: string
let workout: string, second: string, unpublished: string

const publishWorkout = (id: string) => t.as(editor, (db) => db.query("update workouts set status = 'published' where id = $1", [id]))

beforeAll(async () => {
  t = await createTestDb()
  user = await t.makeUser('user')
  other = await t.makeUser('user')
  editor = await t.makeUser('editor')
  admin = await t.makeUser('admin')
  exercise = await publishedExercise(t, editor)
  ;[workout, second, unpublished] = [
    await draftWorkout(t, editor, [{ exercise, seconds: 30 }]),
    await draftWorkout(t, editor, [{ exercise, seconds: 30 }]),
    await draftWorkout(t, editor, [{ exercise, seconds: 30 }]),
  ]
  await publishWorkout(workout)
  await publishWorkout(second)
})
afterAll(() => t?.close())

let count = 0
/** A challenge written by an editor, complete unless told otherwise. */
async function makePlan(days: (string | null)[], languages = ['uz', 'ru', 'en']) {
  return t.as(editor, async (db) => {
    const { id, updated_at } = await one<{ id: string; updated_at: string }>(
      db,
      "insert into plans (slug, kind, level) values ($1, 'challenge', 'beginner') returning id, updated_at",
      [`plan-${++count}`],
    )
    await db.query('select public.replace_plan_days($1, $2, $3)', [id, updated_at, days])
    for (const language of languages) {
      await db.query("insert into plan_translations (plan_id, language, title, review_status) values ($1, $2, 'Title', 'reviewed')", [id, language])
    }
    return id
  })
}
const publish = (id: string) => t.as(editor, (db) => db.query("update plans set status = 'published' where id = $1", [id]))
const statusOf = async (id: string) => (await one<{ status: string }>(t.admin, 'select status from plans where id = $1', [id])).status
const daysOf = async (id: string) =>
  (await t.admin.query<{ day: number; workout_id: string | null }>('select day, workout_id from plan_days where plan_id = $1 order by day', [id])).rows
const replace = (id: string, days: (string | null)[], expected?: string) =>
  t.as(editor, async (db) => {
    const version = expected ?? (await one<{ v: string }>(db, 'select updated_at::text as v from plans where id = $1', [id])).v
    return (await one<{ v: string | null }>(db, 'select public.replace_plan_days($1, $2, $3)::text as v', [id, version, days])).v
  })

describe('publishing a plan', () => {
  test('needs three reviewed texts, a workout, and only published workouts', async () => {
    const good = await makePlan([workout, null, second])
    await publish(good)
    expect(await statusOf(good)).toBe('published')
    for (const id of [
      await makePlan([workout, null], ['uz', 'ru']),
      await makePlan([null, null]),
      await makePlan([]),
      await makePlan([workout, unpublished]),
    ]) {
      await expect(publish(id)).rejects.toThrow(/plan_incomplete/)
    }
  })

  test('needs days without a gap', async () => {
    const id = await makePlan([workout, null, workout])
    await t.as(editor, (db) => db.query('delete from plan_days where plan_id = $1 and day = 2', [id]))
    await expect(publish(id)).rejects.toThrow(/plan_incomplete/)
  })

  test('a changed text or a draft workout takes it offline', async () => {
    const [text, days] = [await makePlan([workout]), await makePlan([workout])]
    await publish(text)
    await publish(days)
    await t.as(editor, (db) => db.query("update plan_translations set title = 'New' where plan_id = $1 and language = 'ru'", [text]))
    expect(await statusOf(text)).toBe('draft')
    await replace(days, [workout, unpublished])
    expect(await statusOf(days)).toBe('draft')
  })

  test('replacing days with other published workouts keeps it online', async () => {
    const id = await makePlan([workout, null, second])
    await publish(id)
    await replace(id, [second, workout])
    expect(await daysOf(id)).toEqual([{ day: 1, workout_id: second }, { day: 2, workout_id: workout }])
    expect(await statusOf(id)).toBe('published')
  })

  test('a workout that goes offline does not take the plan with it, and the plan can still be edited', async () => {
    const id = await makePlan([second])
    await publish(id)
    await t.as(editor, (db) => db.query("update workouts set status = 'draft' where id = $1", [second]))
    expect(await statusOf(id)).toBe('published')
    await t.as(editor, (db) => db.query('update plans set featured = true where id = $1', [id]))
    expect(await statusOf(id)).toBe('published')
    await publishWorkout(second)
  })
})

describe('editing days', () => {
  test('refuses to overwrite a newer save', async () => {
    const id = await makePlan([workout])
    const { v } = await one<{ v: string }>(t.admin, 'select updated_at::text as v from plans where id = $1', [id])
    expect(await replace(id, [workout, null], v)).not.toBeNull()
    expect(await replace(id, [null], v)).toBeNull()
    expect(await daysOf(id)).toHaveLength(2)
  })
  test('takes at most 90 days', async () => {
    const id = await makePlan([workout])
    await expect(replace(id, Array(91).fill(workout))).rejects.toThrow()
  })
  test('only the days that change reach the audit log, with a name that can be read', async () => {
    const id = await makePlan([workout, null, second])
    await t.admin.query('delete from audit_log')
    await replace(id, [workout, workout, second])
    const { rows } = await t.admin.query<{ row_id: string; table_name: string }>('select table_name, row_id from audit_log order by id')
    expect(rows).toEqual([
      { table_name: 'plans', row_id: id },
      { table_name: 'plan_days', row_id: `${id}:2` },
    ])
    await t.as(editor, (db) => db.query("update plan_translations set description = 'x' where plan_id = $1 and language = 'uz'", [id]))
    const last = await one<{ row_id: string }>(t.admin, "select row_id from audit_log where table_name = 'plan_translations'", [])
    expect(last.row_id).toBe(`${id}:uz`)
  })
})

describe('who may see and change plans', () => {
  test('visitors read published plans only, and nobody but staff writes', async () => {
    const [open, hidden] = [await makePlan([workout]), await makePlan([workout])]
    await publish(open)
    for (const who of [null, user]) {
      const seen = await t.as(who, async (db) => ({
        plans: (await db.query('select 1 from plans where id = any($1)', [[open, hidden]])).rows.length,
        days: (await db.query('select 1 from plan_days where plan_id = any($1)', [[open, hidden]])).rows.length,
        texts: (await db.query('select 1 from plan_translations where plan_id = any($1)', [[open, hidden]])).rows.length,
      }))
      expect(seen).toEqual({ plans: 1, days: 1, texts: 3 })
    }
    await expect(t.as(user, (db) => db.query("insert into plans (slug, kind, level) values ('mine', 'plan', 'beginner')"))).rejects.toThrow(/row-level security/)
    await t.as(user, (db) => db.query('delete from plan_days where plan_id = $1', [open]))
    await t.as(user, (db) => db.query("update plans set status = 'draft' where id = $1", [open]))
    expect(await statusOf(open)).toBe('published')
    expect(await daysOf(open)).toHaveLength(1)
  })
})

describe('plans people follow', () => {
  const following = (over: Record<string, unknown> = {}) => ({
    id: crypto.randomUUID(),
    kind: 'plan',
    planId: null,
    titles: {},
    startDate: '2026-12-21',
    days: [workout, null, second],
    endedOn: null,
    editedAt: '2026-12-21T06:00:00Z',
    ...over,
  })
  const save = (who: string | null, value: unknown) =>
    t.as(who, (db) => db.query('select public.save_user_plan($1::jsonb)', [JSON.stringify(value)]))
  const read = async (who: string | null, id: string) =>
    (
      await t.as(who, (db) =>
        db.query<Record<string, unknown>>('select kind, start_date::text, days, ended_on::text, titles from user_plans where id = $1', [id]),
      )
    ).rows[0]

  test('the owner saves and reads one, rest days included; nobody else can', async () => {
    const plan = following({ titles: { uz: 'Reja' } })
    await save(user, plan)
    expect(await read(user, plan.id)).toEqual({ kind: 'plan', start_date: '2026-12-21', days: [workout, null, second], ended_on: null, titles: { uz: 'Reja' } })
    for (const who of [other, editor, admin]) expect(await read(who, plan.id)).toBeUndefined()
    await expect(save(null, following())).rejects.toThrow(/permission denied/)
    // Someone who learns the id cannot take it over.
    await expect(save(other, { ...plan, days: [null], editedAt: '2026-12-21T09:00:00Z' })).rejects.toThrow()
    expect((await read(user, plan.id))?.days).toHaveLength(3)
  })
  test('the newer edit wins, and a clock that runs ahead cannot lock later edits out', async () => {
    const plan = following()
    await save(user, plan)
    await save(user, { ...plan, endedOn: '2026-12-22', editedAt: '2026-12-21T08:00:00Z' })
    await save(user, { ...plan, editedAt: '2026-12-21T07:00:00Z' })
    expect((await read(user, plan.id))?.ended_on).toBe('2026-12-22')
    await save(user, { ...plan, endedOn: '2026-12-23', editedAt: '2036-01-01T00:00:00Z' })
    await save(user, { ...plan, endedOn: null, editedAt: '2036-01-02T00:00:00Z' })
    expect((await read(user, plan.id))?.ended_on).toBeNull()
  })
  test.each([
    ['no days', { days: [] }],
    ['too many days', { days: Array(91).fill(null) }],
    ['a word for a date', { startDate: 'today' }],
    ['an unknown kind', { kind: 'diet' }],
    ['no time of edit', { editedAt: null }],
    ['a page of text for a title', { titles: { uz: 'x'.repeat(3000) } }],
  ])('refuses %s', async (_name, over) => {
    await expect(save(user, following(over))).rejects.toThrow()
  })
  test('a public plan that is removed leaves the copy, and deleting the account deletes it', async () => {
    const id = await makePlan([workout])
    const gone = await t.makeUser('user')
    const plan = following({ kind: 'challenge', planId: id })
    await save(gone, plan)
    await t.admin.query('delete from plans where id = $1', [id])
    expect((await read(gone, plan.id))?.days).toHaveLength(3)
    await t.admin.query('delete from auth.users where id = $1', [gone])
    expect((await t.admin.query('select 1 from user_plans where id = $1', [plan.id])).rows).toEqual([])
  })
  test('a plan whose public plan is already gone is saved without the link', async () => {
    const plan = following({ kind: 'challenge', planId: crypto.randomUUID() })
    await save(user, plan)
    expect(await read(user, plan.id)).toBeDefined()
  })
})

describe('answers', () => {
  const answers = (over: Record<string, unknown> = {}) => ({
    goal: 'stay-fit',
    level: 'beginner',
    daysPerWeek: 3,
    focusAreas: ['core'],
    equipment: ['dumbbell'],
    language: 'ru',
    editedAt: '2026-12-21T06:00:00Z',
    ...over,
  })
  const save = (who: string, value: unknown) => t.as(who, (db) => db.query('select public.save_answers($1::jsonb)', [JSON.stringify(value)]))
  const read = (who: string) =>
    one<Record<string, unknown>>(t.admin, 'select goal, level, days_per_week, focus_areas, equipment, language from profiles where id = $1', [who])

  test('go to the own profile, and the newer ones win', async () => {
    await save(user, answers())
    expect(await read(user)).toEqual({ goal: 'stay-fit', level: 'beginner', days_per_week: 3, focus_areas: ['core'], equipment: ['dumbbell'], language: 'ru' })
    await save(user, answers({ daysPerWeek: 5, editedAt: '2026-12-21T05:00:00Z' }))
    expect((await read(user)).days_per_week).toBe(3)
    await save(user, answers({ daysPerWeek: 5, editedAt: '2026-12-21T07:00:00Z' }))
    expect((await read(user)).days_per_week).toBe(5)
    expect((await read(other)).goal).toBeNull()
  })
  test.each([['goal', { goal: 'fly' }], ['level', { level: 'god' }], ['days', { daysPerWeek: 8 }], ['time', { editedAt: null }]])(
    'refuse a wrong %s',
    async (_name, over) => {
      await expect(save(other, answers(over))).rejects.toThrow()
    },
  )
})
