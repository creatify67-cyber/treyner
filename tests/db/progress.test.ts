import { afterAll, beforeAll, describe, expect, test } from 'vitest'
import { draftWorkout, publishedExercise } from './content-helpers'
import { createTestDb, one, type TestDb } from './setup'

let t: TestDb
let user: string, other: string, editor: string, admin: string

beforeAll(async () => {
  t = await createTestDb()
  user = await t.makeUser('user')
  other = await t.makeUser('user')
  editor = await t.makeUser('editor')
  admin = await t.makeUser('admin')
})
afterAll(() => t?.close())

const entry = (over: Record<string, unknown> = {}) => ({
  date: '2026-12-01',
  weightKg: 72.5,
  waistCm: 80,
  chestCm: null,
  hipsCm: null,
  armCm: null,
  thighCm: null,
  editedAt: '2026-12-01T06:00:00Z',
  ...over,
})
const save = (who: string | null, value: unknown) =>
  t.as(who, (db) => db.query('select public.save_body_metric($1::jsonb)', [JSON.stringify(value)]))
const rowsOf = async (who: string | null, sql = 'select date::text, weight_kg::float as weight, waist_cm::float as waist from body_metrics order by date') =>
  (await t.as(who, (db) => db.query<Record<string, unknown>>(sql))).rows

describe('weight and measurements', () => {
  test('the owner saves and reads them; nobody else does, not even staff', async () => {
    await save(user, entry())
    expect(await rowsOf(user)).toEqual([{ date: '2026-12-01', weight: 72.5, waist: 80 }])
    for (const who of [other, editor, admin]) expect(await rowsOf(who)).toEqual([])
    await expect(rowsOf(null)).rejects.toThrow(/permission denied/)
    await expect(save(null, entry())).rejects.toThrow(/permission denied/)
  })

  test('nobody can write a row for someone else', async () => {
    await expect(
      t.as(other, (db) =>
        db.query("insert into body_metrics (user_id, date, weight_kg, edited_at) values ($1, '2026-12-02', 70, now())", [user]),
      ),
    ).rejects.toThrow(/row-level security/)
    await t.as(other, (db) => db.query('update body_metrics set weight_kg = 99 where user_id = $1', [user]))
    expect((await rowsOf(user))[0].weight).toBe(72.5)
  })

  test('the newer edit of a day wins, whichever arrives last', async () => {
    const day = { date: '2026-12-03' }
    const weight = async () => (await rowsOf(user)).find((row) => row.date === '2026-12-03')?.weight
    await save(user, entry({ ...day, weightKg: 71, editedAt: '2026-12-03T10:00:00Z' }))
    await save(user, entry({ ...day, weightKg: 70, editedAt: '2026-12-03T09:00:00Z' }))
    expect(await weight()).toBe(71)
    await save(user, entry({ ...day, weightKg: 69, editedAt: '2026-12-03T11:00:00Z' }))
    expect(await weight()).toBe(69)
  })

  test('a phone whose clock runs ahead cannot lock later edits out', async () => {
    const day = { date: '2026-12-04' }
    await save(user, entry({ ...day, weightKg: 71, editedAt: '2036-01-01T00:00:00Z' }))
    const { late } = await one<{ late: boolean }>(t.admin, "select edited_at > now() as late from body_metrics where date = '2026-12-04'", [])
    expect(late).toBe(false)
    await save(user, entry({ ...day, weightKg: 68, editedAt: '2036-01-02T00:00:00Z' }))
    expect((await rowsOf(user)).find((row) => row.date === '2026-12-04')?.weight).toBe(68)
  })

  test('clearing a day leaves an empty row, so an older edit from another phone cannot bring it back', async () => {
    const day = { date: '2026-12-05' }
    await save(user, entry({ ...day, editedAt: '2026-12-05T08:00:00Z' }))
    await save(user, entry({ ...day, weightKg: null, waistCm: null, editedAt: '2026-12-05T09:00:00Z' }))
    await save(user, entry({ ...day, editedAt: '2026-12-05T08:30:00Z' }))
    expect((await rowsOf(user)).find((row) => row.date === '2026-12-05')).toEqual({ date: '2026-12-05', weight: null, waist: null })
  })

  test.each([
    ['a word for a date', { date: 'today' }],
    ['a day that does not exist', { date: '2026-13-01' }],
    ['a day far ahead', { date: '2099-01-01' }],
    ['a day long ago', { date: '1899-12-31' }],
    ['a weight too low', { weightKg: 7 }],
    ['a weight too high', { weightKg: 725 }],
    ['a waist too small', { waistCm: 2 }],
    ['a thigh too big', { thighCm: 301 }],
    ['no time of edit', { editedAt: null }],
  ])('refuses %s', async (_name, over) => {
    await expect(save(user, entry({ date: '2026-12-06', ...over }))).rejects.toThrow()
    expect((await rowsOf(user)).some((row) => row.date === '2026-12-06')).toBe(false)
  })

  test('deleting the account deletes them', async () => {
    const gone = await t.makeUser('user')
    await save(gone, entry())
    await t.admin.query('delete from auth.users where id = $1', [gone])
    expect((await t.admin.query('select 1 from body_metrics where user_id = $1', [gone])).rows).toEqual([])
  })
})

describe('trained_exercises', () => {
  const trained = async (who: string | null, since = '2026-12-10') =>
    (
      await t.as(who, (db) =>
        db.query<{ log_id: string; local_date: string; primary_muscles: string[]; secondary_muscles: string[] }>(
          'select log_id, local_date::text, primary_muscles, secondary_muscles from public.trained_exercises($1) order by local_date',
          [since],
        ),
      )
    ).rows

  test("gives the caller's own finished exercises since a day, also when one is a draft now", async () => {
    const [kept, dropped] = [await publishedExercise(t, editor), await publishedExercise(t, editor)]
    await t.admin.query("update exercises set primary_muscles = '{chest}', secondary_muscles = '{triceps}' where id = $1", [kept])
    await t.admin.query("update exercises set primary_muscles = '{quads}', secondary_muscles = '{glutes}' where id = $1", [dropped])
    const workout = await draftWorkout(t, editor, [{ exercise: kept, seconds: 30 }])
    const log = (id: string, localDate: string, exercises: unknown[]) => ({
      id, workoutId: workout, title: 'x', startedAt: `${localDate}T06:00:00Z`, localDate, durationSeconds: 60, kcal: 1, exercises,
    })
    const done = (position: number, exerciseId: string, skipped = false) => ({ position, exerciseId, secondsDone: 30, repsDone: null, skipped })
    const [old, recent] = [crypto.randomUUID(), crypto.randomUUID()]
    const saveLog = (value: unknown) =>
      t.as(user, (db) => db.query('select public.save_workout_log($1::jsonb)', [JSON.stringify(value)]))
    await saveLog(log(old, '2026-12-09', [done(0, kept)]))
    await saveLog(log(recent, '2026-12-10', [done(0, kept), done(1, dropped), done(2, kept, true)]))
    await t.admin.query("update exercises set status = 'draft' where id = $1", [dropped])

    const rows = await trained(user)
    expect(rows).toHaveLength(2)
    expect(rows.every((row) => row.log_id === recent && row.local_date === '2026-12-10')).toBe(true)
    expect(rows.map((row) => row.primary_muscles[0]).sort()).toEqual(['chest', 'quads'])
    expect(rows.find((row) => row.primary_muscles[0] === 'chest')?.secondary_muscles).toEqual(['triceps'])
    expect(await trained(user, '2026-12-09')).toHaveLength(3)
    for (const who of [other, admin]) expect(await trained(who, '2026-12-01')).toEqual([])
    await expect(trained(null)).rejects.toThrow(/permission denied/)
  })
})
